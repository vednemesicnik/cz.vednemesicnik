import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { get, route } from 'remix/routes'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSignedInUntilCookie,
} from './cookies.ts'
import { decideDomainSignIn, type SignInAdmission } from './domain-decision.ts'
import { createFakeGoogle } from './fake-google.server.ts'
import {
  createGoogleSignInController,
  type GoogleSignInOptions,
} from './google-controller.server.ts'
import { QUIET_GOOGLE_ERRORS } from './silent-sign-in.ts'

const ENVIRONMENT = { NODE_ENV: 'test', SESSION_SECRET: 'test-secret' }
const COOKIES = { lifetime: Temporal.Duration.from({ hours: 7 * 24 }), prefix: 'app' }
const AT = Temporal.Instant.from('2026-12-17T08:00:00Z')

const routes = route({
  google: {
    start: get('/sign-in/google'),
    callback: get('/sign-in/google/callback'),
  },
  peek: get('/peek'),
})

const EVA = {
  email: 'eva.mala@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Eva Malá',
}

/** An app on the controller, whose hooks write down what they were handed and in what order. */
function signInApp(overrides: Partial<GoogleSignInOptions<SignInAdmission, 'domain'>> = {}) {
  let fake = createFakeGoogle(EVA)
  let calls: string[] = []
  let sessionCookie = createSessionCookie(ENVIRONMENT, COOKIES)
  let router = createRouter({
    middleware: [session(sessionCookie, createMemorySessionStorage())],
  })

  router.map(
    routes.google,
    createGoogleSignInController(routes.google, {
      chooseAccount: createChooseAccountCookie(ENVIRONMENT, COOKIES),
      credentials: null,
      decide: (_context, profile, domain) => decideDomainSignIn(profile, domain),
      domain: 'vednemesicnik.test',
      fake,
      home: '/home',
      lifetime: COOKIES.lifetime,
      now: () => AT,
      open(session, admission) {
        calls.push(`open ${session.get('before') ?? '-'} ${admission.email}`)
        session.set('person', { displayName: admission.displayName, email: admission.email })
      },
      origin: 'http://localhost',
      async record(context, { admission, at, profile }) {
        context.get(Session)?.set('before', 'recorded')
        calls.push(`record ${admission.email} ${profile.name} ${at}`)
      },
      refuse(_context, refusal, redirectTo) {
        calls.push(`refuse ${refusal.reason} ${refusal.email ?? '-'} ${redirectTo ?? '-'}`)
        return new Response(null, { status: 303, headers: { Location: '/sign-in' } })
      },
      signedInUntil: createSignedInUntilCookie(ENVIRONMENT, COOKIES),
      signInPath: '/sign-in',
      ...overrides,
    }),
  )
  router.map(routes.peek, (context) =>
    Response.json({
      id: context.get(Session).id,
      person: context.get(Session).get('person') ?? null,
    }),
  )

  /** The session cookie a response set, as the next request sends it. */
  let cookieOf = (response: Response) =>
    response.headers
      .getSetCookie()
      .find((line) => line.startsWith('app_session='))
      ?.split(';')[0] ?? ''

  return { calls, cookieOf, fake, router }
}

describe('the Google sign-in controller', () => {
  it('takes the fake Google’s way straight back to the callback, with a local `redirectTo` only', async () => {
    let { router } = signInApp()

    let local = await router.fetch('http://localhost/sign-in/google?redirectTo=%2Fsettings')
    assert.equal(local.status, 303)
    assert.equal(local.headers.get('Location'), '/sign-in/google/callback?redirectTo=%2Fsettings')

    let foreign = await router.fetch(
      'http://localhost/sign-in/google?redirectTo=https%3A%2F%2Fexternal.test%2F',
    )
    assert.equal(foreign.headers.get('Location'), '/sign-in/google/callback')
  })

  it('opens no session at a chosen start on the fake Google’s way', async () => {
    let { cookieOf, router } = signInApp()

    let start = await router.fetch('http://localhost/sign-in/google?redirectTo=%2Fsettings')
    assert.equal(cookieOf(start), '')
  })

  it('records the sign-in, rotates the session, fills it and goes on with the marker', async () => {
    let { calls, cookieOf, router } = signInApp()

    let before = await router.fetch('http://localhost/peek')
    let anonymous = cookieOf(before)
    let { id: anonymousId } = (await before.json()) as { id: string }

    let signedIn = await router.fetch(
      'http://localhost/sign-in/google/callback?redirectTo=%2Fsettings',
      { headers: { Cookie: anonymous } },
    )
    assert.equal(signedIn.status, 303)
    assert.equal(signedIn.headers.get('Location'), '/settings')
    assert.deepEqual(calls, [
      'record eva.mala@vednemesicnik.test Eva Malá 2026-12-17T08:00:00Z',
      'open recorded eva.mala@vednemesicnik.test',
    ])
    assert.ok(
      signedIn.headers
        .getSetCookie()
        .some((line) => line.startsWith('app_signed_in_until=') && line.includes('Max-Age')),
    )

    let after = await router.fetch('http://localhost/peek', {
      headers: { Cookie: cookieOf(signedIn) },
    })
    let { id, person } = (await after.json()) as { id: string; person: unknown }
    assert.notEqual(id, anonymousId)
    assert.deepEqual(person, { displayName: 'Eva Malá', email: 'eva.mala@vednemesicnik.test' })
  })

  it('goes home without a `redirectTo`', async () => {
    let { router } = signInApp()
    let signedIn = await router.fetch('http://localhost/sign-in/google/callback')
    assert.equal(signedIn.headers.get('Location'), '/home')
  })

  it('hands a refusal to the app with its reason, the address and where it was headed', async () => {
    let { calls, fake, router } = signInApp()
    fake.answerAs({ ...EVA, email: 'eva@external.test', hostedDomain: 'external.test' })

    let refused = await router.fetch(
      'http://localhost/sign-in/google/callback?redirectTo=%2Fsettings',
    )
    assert.equal(refused.headers.get('Location'), '/sign-in')
    assert.deepEqual(calls, ['refuse domain eva@external.test /settings'])
    assert.ok(
      !refused.headers.getSetCookie().some((line) => line.startsWith('app_signed_in_until=')),
    )
  })

  it('refuses a return that did not finish as `oauth`, with one line in the log', async (testContext) => {
    let { calls, fake, router } = signInApp()
    let lines: string[] = []
    testContext.mock.method(console, 'error', (line: string) => {
      lines.push(line)
    })
    fake.answerAs(new Error('access_denied'))

    await router.fetch('http://localhost/sign-in/google/callback?redirectTo=%2Fsettings')
    assert.deepEqual(calls, ['refuse oauth - -'])
    assert.deepEqual(lines, ['[auth] Google sign-in did not finish: access_denied'])
  })

  it('refuses every attempt as `oauth` without a client, keeping `redirectTo` on the way there', async () => {
    let { calls, router } = signInApp({ fake: undefined })

    await router.fetch('http://localhost/sign-in/google?redirectTo=%2Fsettings')
    await router.fetch('http://localhost/sign-in/google/callback')
    assert.deepEqual(calls, ['refuse oauth - /settings', 'refuse oauth - -'])
  })

  it('reads the domain off the request when the app says so', async () => {
    let { calls, router } = signInApp({
      domain: (context) => context.url.searchParams.get('d') ?? '',
    })

    await router.fetch('http://localhost/sign-in/google/callback?d=external.test')
    assert.deepEqual(calls, ['refuse domain eva.mala@vednemesicnik.test -'])
  })
})

/**
 * A browser's cookies across the flow, as it keeps them: a cookie set again replaces the old one,
 * one with `Max-Age=0` is forgotten.
 */
function cookieJar() {
  let jar = new Map<string, string>()
  return {
    header: () => [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
    has: (name: string) => jar.has(name),
    take(response: Response) {
      for (let line of response.headers.getSetCookie()) {
        let [pair = ''] = line.split(';')
        let name = pair.slice(0, pair.indexOf('='))
        let value = pair.slice(pair.indexOf('=') + 1)
        if (line.includes('Max-Age=0')) jar.delete(name)
        else jar.set(name, value)
      }
      return response
    },
  }
}

describe('a silent sign-in', () => {
  async function silently(
    app: ReturnType<typeof signInApp>,
    jar = cookieJar(),
    redirectTo = '%2Fsettings',
  ) {
    let start = jar.take(
      await app.router.fetch(`http://localhost/sign-in/google?silent=1&redirectTo=${redirectTo}`, {
        headers: { Cookie: jar.header() },
      }),
    )
    let location = start.headers.get('Location') ?? ''
    if (!location.startsWith('/sign-in/google/callback')) return { jar, response: start }
    let back = await app.router.fetch(`http://localhost${location}`, {
      headers: { Cookie: jar.header() },
    })
    return { jar, response: jar.take(back) }
  }

  it('lets the account Google holds in, with the app’s checks, and forgets the marker', async () => {
    let app = signInApp()
    app.fake.answerSilentlyAs('account')

    let { jar, response } = await silently(app)
    assert.equal(response.headers.get('Location'), '/settings')
    assert.deepEqual(app.calls, [
      'record eva.mala@vednemesicnik.test Eva Malá 2026-12-17T08:00:00Z',
      'open recorded eva.mala@vednemesicnik.test',
    ])
    assert.ok(jar.has('app_signed_in_until'))
    assert.ok(!jar.has('app_choose_account'))
  })

  for (let code of QUIET_GOOGLE_ERRORS) {
    it(`ends on the sign-in page without a message or a log line when Google says ${code}`, async (testContext) => {
      let app = signInApp()
      let lines: string[] = []
      testContext.mock.method(console, 'error', (line: string) => {
        lines.push(line)
      })
      app.fake.answerSilentlyAs(code)

      let { jar, response } = await silently(app)
      assert.equal(response.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
      assert.deepEqual(app.calls, [])
      assert.deepEqual(lines, [])
      assert.ok(!jar.has('app_signed_in_until'))
    })
  }

  it('ends on the sign-in page without a message after a return that failed, with a log line', async (testContext) => {
    let app = signInApp()
    let lines: string[] = []
    testContext.mock.method(console, 'error', (line: string) => {
      lines.push(line)
    })
    app.fake.answerSilentlyAs(new Error('server_error'))

    let { response } = await silently(app)
    assert.equal(response.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    assert.deepEqual(app.calls, [])
    assert.deepEqual(lines, ['[auth] A silent Google sign-in did not finish: server_error'])
  })

  it('ends on the sign-in page without a message when the app refuses the account', async () => {
    let app = signInApp()
    app.fake.answerAs({ ...EVA, email: 'eva@external.test', hostedDomain: 'external.test' })
    app.fake.answerSilentlyAs('account')

    let { response } = await silently(app)
    assert.equal(response.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    assert.deepEqual(app.calls, [])
  })

  it('is made once a visit: the next attempt goes to the sign-in page until a sign-in', async () => {
    let app = signInApp()
    let { jar } = await silently(app)
    assert.ok(jar.has('app_choose_account'))

    app.fake.answerSilentlyAs('account')
    let again = await silently(app, jar)
    assert.equal(again.response.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    assert.deepEqual(app.calls, [])

    let chosen = jar.take(
      await app.router.fetch('http://localhost/sign-in/google/callback', {
        headers: { Cookie: jar.header() },
      }),
    )
    assert.equal(chosen.headers.get('Location'), '/home')
    assert.ok(!jar.has('app_choose_account'))
  })

  it('drops a `redirectTo` off the app, let in or not', async () => {
    let foreign = 'https%3A%2F%2Fexternal.test%2F'
    let quiet = signInApp()
    let refused = await silently(quiet, cookieJar(), foreign)
    assert.equal(refused.response.headers.get('Location'), '/sign-in')

    let welcome = signInApp()
    welcome.fake.answerSilentlyAs('account')
    let admitted = await silently(welcome, cookieJar(), foreign)
    assert.equal(admitted.response.headers.get('Location'), '/home')
  })

  it('is not made after a sign-out, whose marker comes with the browser', async () => {
    let app = signInApp()
    app.fake.answerSilentlyAs('account')
    let chooseAccount = createChooseAccountCookie(ENVIRONMENT, COOKIES)
    let marker = (await chooseAccount.serialize('1')).split(';')[0] ?? ''

    let start = await app.router.fetch(
      'http://localhost/sign-in/google?silent=1&redirectTo=%2Fsettings',
      { headers: { Cookie: marker } },
    )
    assert.equal(start.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    assert.deepEqual(app.calls, [])
  })

  it('is forgotten by a chosen start, whose return is a chosen sign-in', async () => {
    let app = signInApp()
    let jar = cookieJar()
    jar.take(
      await app.router.fetch('http://localhost/sign-in/google?silent=1', {
        headers: { Cookie: jar.header() },
      }),
    )
    let start = jar.take(
      await app.router.fetch('http://localhost/sign-in/google?redirectTo=%2Fsettings', {
        headers: { Cookie: jar.header() },
      }),
    )
    let back = await app.router.fetch(`http://localhost${start.headers.get('Location')}`, {
      headers: { Cookie: jar.header() },
    })
    assert.equal(back.headers.get('Location'), '/settings')
  })
})

describe('a silent sign-in with Google', () => {
  let credentials = { clientId: 'id', clientSecret: 'secret' }

  it('asks Google with `prompt=none` and the domain, and a chosen one with its chooser', async () => {
    let { router } = signInApp({ credentials, fake: undefined })

    let silent = await router.fetch('http://localhost/sign-in/google?silent=1')
    let asked = new URL(silent.headers.get('Location') ?? '')
    assert.equal(asked.origin, 'https://accounts.google.com')
    assert.equal(asked.searchParams.get('prompt'), 'none')
    assert.equal(asked.searchParams.get('hd'), 'vednemesicnik.test')

    let chosen = await router.fetch('http://localhost/sign-in/google')
    let chooser = new URL(chosen.headers.get('Location') ?? '')
    assert.equal(chooser.searchParams.get('prompt'), 'select_account')
  })

  it('takes Google’s `login_required` quietly, and another error with a log line', async (testContext) => {
    let lines: string[] = []
    testContext.mock.method(console, 'error', (line: string) => {
      lines.push(line)
    })

    for (let code of ['login_required', 'access_denied']) {
      let app = signInApp({ credentials, fake: undefined })
      let jar = cookieJar()
      let start = jar.take(
        await app.router.fetch('http://localhost/sign-in/google?silent=1&redirectTo=%2Fsettings'),
      )
      let state = new URL(start.headers.get('Location') ?? '').searchParams.get('state') ?? ''
      let back = await app.router.fetch(
        `http://localhost/sign-in/google/callback?${new URLSearchParams({ error: code, state })}`,
        { headers: { Cookie: jar.header() } },
      )
      assert.equal(back.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
      assert.deepEqual(app.calls, [])
    }
    assert.deepEqual(lines, ['[auth] A silent Google sign-in did not finish: access_denied'])
  })

  it('refuses a chosen return with Google’s `login_required` as `oauth`, with a log line', async (testContext) => {
    let lines: string[] = []
    testContext.mock.method(console, 'error', (line: string) => {
      lines.push(line)
    })
    let app = signInApp({ credentials, fake: undefined })
    let jar = cookieJar()
    let start = jar.take(await app.router.fetch('http://localhost/sign-in/google'))
    let state = new URL(start.headers.get('Location') ?? '').searchParams.get('state') ?? ''

    await app.router.fetch(
      `http://localhost/sign-in/google/callback?${new URLSearchParams({ error: 'login_required', state })}`,
      { headers: { Cookie: jar.header() } },
    )
    assert.deepEqual(app.calls, ['refuse oauth - -'])
    assert.deepEqual(lines, ['[auth] Google sign-in did not finish: login_required'])
  })

  it('opens no session for a return nobody started', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let app = signInApp({ credentials, fake: undefined })

    let stray = await app.router.fetch('http://localhost/sign-in/google/callback?code=x&state=y')
    assert.equal(app.cookieOf(stray), '')
  })
})
