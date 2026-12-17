import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { get, route } from 'remix/routes'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { createSessionCookie, createSignedInUntilCookie } from './cookies.ts'
import { decideDomainSignIn, type SignInAdmission } from './domain-decision.ts'
import { createFakeGoogle } from './fake-google.server.ts'
import {
  createGoogleSignInController,
  type GoogleSignInOptions,
} from './google-controller.server.ts'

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

  it('refuses a return that did not finish as `oauth`, with one line in the log', async (t) => {
    let { calls, fake, router } = signInApp()
    let lines: string[] = []
    t.mock.method(console, 'error', (line: string) => {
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
