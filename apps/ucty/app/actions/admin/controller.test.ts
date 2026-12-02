import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from 'remix/assert'
import { after, before, describe, it } from 'remix/test'

import { createFakeGoogle, type FakeAccount } from '../../auth/fake-google.server.ts'
import type { Environment } from '../../environment.server.ts'
import { createUcty, type Ucty } from '../../ucty.server.ts'

const ORIGIN = 'http://127.0.0.1:44210'

const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}
const JAKUB: FakeAccount = {
  email: 'jakub.novak@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Jakub Novák',
}
const PETR: FakeAccount = {
  email: 'petr.maly@external.test',
  hostedDomain: null,
  name: 'Petr Malý',
}

const ENVIRONMENT: Environment = {
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  ADMIN_EMAIL: MARIE.email,
  NODE_ENV: 'test',
}

/** A browser with a cookie jar, following no redirect. */
function browserOf(app: Ucty) {
  let jar = new Map<string, string>()

  function keep(response: Response): Response {
    for (let line of response.headers.getSetCookie()) {
      let [pair = '', ...attributes] = line.split(';')
      let separator = pair.indexOf('=')
      let name = pair.slice(0, separator).trim()
      let value = pair.slice(separator + 1).trim()
      let isGone =
        value === '' || attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute))
      if (isGone) jar.delete(name)
      else jar.set(name, value)
    }
    return response
  }

  function headers(extra: HeadersInit = {}): Headers {
    let all = new Headers(extra)
    if (jar.size > 0)
      all.set('Cookie', [...jar].map(([name, value]) => `${name}=${value}`).join('; '))
    return all
  }

  async function get(path: string): Promise<Response> {
    return keep(await app.fetch(new Request(new URL(path, ORIGIN), { headers: headers() })))
  }

  return {
    cookie: (name: string) => jar.get(name),
    get,
    async post(path: string, fields: Record<string, string>, origin = ORIGIN): Promise<Response> {
      let request = new Request(new URL(path, ORIGIN), {
        body: new URLSearchParams(fields),
        headers: headers({ Origin: origin }),
        method: 'POST',
      })
      return keep(await app.fetch(request))
    },
    /** `Přihlásit se přes Google` and the return from the fake Google, as a browser follows them. */
    async signIn(redirectTo?: string): Promise<Response> {
      await get('/admin/sign-in')
      let query = redirectTo === undefined ? '' : `?${new URLSearchParams({ redirectTo })}`
      let start = await get(`/admin/sign-in/google${query}`)
      return get(start.headers.get('Location') ?? '')
    },
    async csrfToken(from: string): Promise<string> {
      let html = await (await get(from)).text()
      return /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    },
  }
}

let directory: string
let databaseFile: string
let google: ReturnType<typeof createFakeGoogle>
let app: Ucty

describe('the administrators’ sign-in', () => {
  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ucty-admin-'))
    databaseFile = join(directory, 'ucty.sqlite')
    google = createFakeGoogle(MARIE)
    app = await createUcty({ ...ENVIRONMENT, DATABASE_PATH: databaseFile }, { fakeGoogle: google })
  })

  after(async () => {
    await app.close()
    await rm(directory, { force: true, recursive: true })
  })

  it('sends a visitor without a session to the sign-in, keeping where they were headed', async () => {
    let response = await browserOf(app).get('/admin/settings')

    assert.equal(response.status, 303)
    assert.equal(
      response.headers.get('Location'),
      `/admin/sign-in?${new URLSearchParams({ redirectTo: '/admin/settings' })}`,
    )
  })

  it('lets a listed administrator in, rotating the id, and lands in Settings', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.get('/admin/sign-in')
    let before = browser.cookie('ucty_session')

    let response = await browser.signIn()
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/admin')
    assert.notEqual(browser.cookie('ucty_session'), before)

    let landing = await browser.get('/admin')
    assert.equal(landing.headers.get('Location'), '/admin/settings')

    let settings = await browser.get('/admin/settings')
    let body = await settings.text()
    assert.equal(settings.status, 200)
    assert.match(body, /Marie Horáková/)
    assert.equal(body.split(`${MARIE.email}<small>`).length - 1, 2)
    assert.match(body, /Přístup do správy má jen tento účet \(<code>ADMIN_EMAIL<\/code>\)\./)
    assert.match(body, /Vždy se používá adresa správce\./)
    assert.equal([...body.matchAll(/<code>ADMIN_EMAIL<\/code>/g)].length, 1)
    assert.doesNotMatch(body, /Přidáno|Správci|Odebrat|Změnit/)
    assert.match(body, /Odhlásit se/)
    for (let [, id] of body.matchAll(/<section aria-labelledby="([^"]+)"/g)) {
      assert.match(body, new RegExp(`<h2 id="${id}">`), id)
    }
    assert.equal([...body.matchAll(/<section aria-labelledby=/g)].length, 2)
  })

  it('follows the page it was headed to, and only within the app', async () => {
    google.answerAs(MARIE)
    let local = await browserOf(app).signIn('/admin/settings')
    assert.equal(local.headers.get('Location'), '/admin/settings')

    let foreign = await browserOf(app).signIn('//external.test/')
    assert.equal(foreign.headers.get('Location'), '/admin')
  })

  it('refuses an account on the domain that is not listed, naming it on the page', async () => {
    google.answerAs(JAKUB)
    let browser = browserOf(app)
    let response = await browser.signIn()

    assert.equal(response.headers.get('Location'), '/admin/sign-in?error=not-admin')
    let page = await (await browser.get('/admin/sign-in?error=not-admin')).text()
    assert.match(page, /jakub\.novak@vednemesicnik\.test/)
    assert.match(page, /nemá přístup do správy/)
    assert.equal((await browser.get('/admin/settings')).status, 303)
  })

  it('refuses an account off the domain, and one whose address Google did not verify', async () => {
    google.answerAs(PETR)
    let personal = await browserOf(app).signIn()
    assert.equal(personal.headers.get('Location'), '/admin/sign-in?error=domain')

    let unverified = createFakeGoogle(MARIE)
    let other = await createUcty(
      { ...ENVIRONMENT, DATABASE_PATH: ':memory:' },
      {
        fakeGoogle: {
          answer: () => ({ ...(unverified.answer() as object), email_verified: false }),
        },
      },
    )
    try {
      let response = await browserOf(other).signIn()
      assert.equal(response.headers.get('Location'), '/admin/sign-in?error=domain')
    } finally {
      await other.close()
    }
  })

  it('says oauth when the return from Google does not finish', async (t) => {
    let errors: string[] = []
    t.mock.method(console, 'error', (line: string) => {
      errors.push(line)
    })
    google.answerAs(new Error('denied'))
    let response = await browserOf(app).signIn()
    assert.equal(response.headers.get('Location'), '/admin/sign-in?error=oauth')
    assert.deepEqual(errors, ['[auth] Google sign-in did not finish: denied'])
  })

  it('signs out by POST only, rotating the id, and the old one is worthless', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    let signedIn = browser.cookie('ucty_session') ?? ''

    assert.notEqual((await browser.get('/admin/sign-out')).status, 303)

    let token = await browser.csrfToken('/admin/settings')
    let response = await browser.post('/admin/sign-out', { _csrf: token })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/admin/sign-in')
    assert.notEqual(browser.cookie('ucty_session'), signedIn)
    assert.equal((await browser.get('/admin/settings')).status, 303)

    let replay = await app.fetch(
      new Request(new URL('/admin/settings', ORIGIN), {
        headers: { Cookie: `ucty_session=${signedIn}` },
      }),
    )
    assert.equal(replay.status, 303)
  })

  it('refuses a form from another origin or without its token', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    let token = await browser.csrfToken('/admin/settings')

    let foreign = await browser.post('/admin/sign-out', { _csrf: token }, 'https://external.test')
    assert.equal(foreign.status, 403)
    let tokenless = await browser.post('/admin/sign-out', {})
    assert.equal(tokenless.status, 403)
    assert.equal((await browser.get('/admin/settings')).status, 200)
  })

  it('reads the list on every request: a removed administrator is out at once', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    assert.equal((await browser.get('/admin/settings')).status, 200)

    let connection = new DatabaseSync(databaseFile)
    try {
      connection
        .prepare('UPDATE administrators SET removed_at = ? WHERE email = ?')
        .run('2026-12-01T08:00:00.000Z', MARIE.email)
      assert.equal((await browser.get('/admin/settings')).status, 303)
    } finally {
      connection.prepare('UPDATE administrators SET removed_at = NULL').run()
      connection.close()
    }
  })

  it('gives the applicant’s page no session', async () => {
    let response = await browserOf(app).get('/')
    assert.equal(response.status, 200)
    assert.deepEqual(response.headers.getSetCookie(), [])
  })
})

describe('the administrator from ADMIN_EMAIL', () => {
  /** The listed and the removed administrators, and whose sessions are left, on `file`. */
  function stored(file: string) {
    let connection = new DatabaseSync(file)
    try {
      return {
        listed: connection
          .prepare('SELECT email, added_by FROM administrators WHERE removed_at IS NULL')
          .all()
          .map((row) => [row.email, row.added_by]),
        removed: connection
          .prepare('SELECT email FROM administrators WHERE removed_at IS NOT NULL')
          .all()
          .map((row) => row.email),
        sessions: connection
          .prepare("SELECT email FROM sessions WHERE email IS NOT NULL AND email != ''")
          .all()
          .map((row) => row.email),
      }
    } finally {
      connection.close()
    }
  }

  async function inDatabase(run: (file: string) => Promise<void>): Promise<void> {
    let folder = await mkdtemp(join(tmpdir(), 'ucty-admin-email-'))
    try {
      await run(join(folder, 'ucty.sqlite'))
    } finally {
      await rm(folder, { force: true, recursive: true })
    }
  }

  it('changes nothing on a restart with the same address', async () => {
    await inDatabase(async (file) => {
      await (await createUcty({ ...ENVIRONMENT, DATABASE_PATH: file })).close()
      await (await createUcty({ ...ENVIRONMENT, DATABASE_PATH: file })).close()

      assert.deepEqual(stored(file), { listed: [[MARIE.email, null]], removed: [], sessions: [] })
    })
  })

  it('replaces the listed administrator with another address and signs them out', async () => {
    await inDatabase(async (file) => {
      let google = createFakeGoogle(MARIE)
      let first = await createUcty({ ...ENVIRONMENT, DATABASE_PATH: file }, { fakeGoogle: google })
      let cookie: string
      try {
        let browser = browserOf(first)
        await browser.signIn()
        assert.equal((await browser.get('/admin/settings')).status, 200)
        cookie = browser.cookie('ucty_session') ?? ''
      } finally {
        await first.close()
      }
      assert.deepEqual(stored(file).sessions, [MARIE.email])

      let second = await createUcty(
        { ...ENVIRONMENT, ADMIN_EMAIL: JAKUB.email, DATABASE_PATH: file },
        { fakeGoogle: google },
      )
      try {
        assert.deepEqual(stored(file), {
          listed: [[JAKUB.email, null]],
          removed: [MARIE.email],
          sessions: [],
        })
        let replay = await second.fetch(
          new Request(new URL('/admin/settings', ORIGIN), {
            headers: { Cookie: `ucty_session=${cookie}` },
          }),
        )
        assert.equal(replay.status, 303)
      } finally {
        await second.close()
      }
    })
  })

  it('lists nobody outside production when it is empty', async () => {
    await inDatabase(async (file) => {
      await (await createUcty({ ...ENVIRONMENT, DATABASE_PATH: file })).close()
      await (await createUcty({ ...ENVIRONMENT, ADMIN_EMAIL: '', DATABASE_PATH: file })).close()

      assert.deepEqual(stored(file), { listed: [], removed: [MARIE.email], sessions: [] })
    })
  })
})

describe('the way to Google itself', () => {
  it('refuses with oauth when no client is configured', async () => {
    let app = await createUcty({ ...ENVIRONMENT, DATABASE_PATH: ':memory:' })
    try {
      let browser = browserOf(app)
      let start = await browser.get('/admin/sign-in/google')
      assert.equal(start.headers.get('Location'), '/admin/sign-in?error=oauth')
      let callback = await browser.get('/admin/sign-in/google/callback?code=x&state=y')
      assert.equal(callback.headers.get('Location'), '/admin/sign-in?error=oauth')
    } finally {
      await app.close()
    }
  })

  it('sends the browser to Google with state and PKCE, and refuses a return it did not start', async (t) => {
    t.mock.method(console, 'error', () => {})
    let app = await createUcty({
      ...ENVIRONMENT,
      DATABASE_PATH: ':memory:',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    })
    try {
      let browser = browserOf(app)
      let start = await browser.get('/admin/sign-in/google?redirectTo=%2Fadmin%2Fsettings')
      let location = new URL(start.headers.get('Location') ?? '')
      assert.equal(location.hostname, 'accounts.google.com')
      assert.ok(location.searchParams.get('state'))
      assert.equal(location.searchParams.get('code_challenge_method'), 'S256')
      assert.equal(location.searchParams.get('hd'), 'vednemesicnik.test')
      assert.equal(
        location.searchParams.get('redirect_uri'),
        `${ORIGIN}/admin/sign-in/google/callback`,
      )

      let forged = await browserOf(app).get('/admin/sign-in/google/callback?code=x&state=forged')
      assert.equal(forged.headers.get('Location'), '/admin/sign-in?error=oauth')
    } finally {
      await app.close()
    }
  })
})
