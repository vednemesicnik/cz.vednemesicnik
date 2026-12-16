import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createSignedInUntilCookie } from '../../auth/session.server.ts'
import type { Environment } from '../../environment.server.ts'
import {
  createFakeMailer,
  type FakeMailer,
} from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { routes } from '../../routes.ts'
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
    /** Puts a cookie into the jar as a response would, `name=value` with its attributes. */
    keepCookie: (line: string) => keep(new Response(null, { headers: { 'Set-Cookie': line } })),
    get,
    async post(
      path: string,
      fields: Record<string, string>,
      origin = ORIGIN,
      extra: HeadersInit = {},
    ): Promise<Response> {
      let request = new Request(new URL(path, ORIGIN), {
        body: new URLSearchParams(fields),
        headers: headers({ ...Object.fromEntries(new Headers(extra)), Origin: origin }),
        method: 'POST',
      })
      return keep(await app.fetch(request))
    },
    /** `Přihlásit se přes Google` and the return from the fake Google, as a browser follows them. */
    async signIn(redirectTo?: string): Promise<Response> {
      await get(routes.admin.signIn.href())
      let query = redirectTo === undefined ? '' : `?${new URLSearchParams({ redirectTo })}`
      let start = await get(`${routes.admin.google.start.href()}${query}`)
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
    let response = await browserOf(app).get(routes.admin.settings.href())

    assert.equal(response.status, 303)
    assert.equal(
      response.headers.get('Location'),
      `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: routes.admin.settings.href() })}`,
    )
  })

  it('lets a listed administrator in, rotating the id, and lands on the requests', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.get(routes.admin.signIn.href())
    let before = browser.cookie('ucty_session')

    let response = await browser.signIn()
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.admin.requests.index.href())
    assert.notEqual(browser.cookie('ucty_session'), before)
    let session = response.headers.getSetCookie().find((line) => line.startsWith('ucty_session='))
    assert.match(session ?? '', /; Path=\/admin(;|$)/)

    let landing = await browser.get(routes.admin.requests.index.href())
    assert.equal(landing.status, 200)
    assert.match(await landing.text(), /Žádná žádost nečeká/)

    let settings = await browser.get(routes.admin.settings.href())
    let body = await settings.text()
    assert.equal(settings.status, 200)
    assert.match(body, /Marie Horáková/)
    assert.equal(
      [...body.matchAll(/>marie\.horakova<wbr\s*\/?><span[^>]*>@vednemesicnik/g)].length,
      2,
    )
    assert.match(body, /Přístup do správy má jen tento účet\./)
    assert.match(body, /Vždy se používá adresa správce\./)
    assert.doesNotMatch(body, /ADMIN_EMAIL/)
    assert.doesNotMatch(body, /Přidáno|Správci|Odebrat|Změnit/)
    assert.match(body, /Odhlásit se/)
    // Outside production the foot's last line says so and links nothing, in the column and in
    // the menu (2h61bu5l).
    assert.equal([...body.matchAll(/<span [^>]*>Vývojové prostředí<\/span>/g)].length, 2)
    for (let [, id] of body.matchAll(/<section aria-labelledby="([^"]+)"/g)) {
      assert.match(body, new RegExp(`<h2 id="${id}"[^>]*>`), id)
    }
    assert.equal([...body.matchAll(/<section aria-labelledby=/g)].length, 2)
  })

  it('leads /admin to the requests, and on to the sign-in for a visitor without a session', async () => {
    let browser = browserOf(app)
    let admin = await browser.get(routes.admin.index.href())
    assert.equal(admin.status, 303)
    assert.equal(admin.headers.get('Location'), routes.admin.requests.index.href())
    let list = await browser.get(routes.admin.requests.index.href())
    assert.equal(list.status, 303)
    assert.match(list.headers.get('Location') ?? '', /^\/admin\/sign-in\?/)

    google.answerAs(MARIE)
    await browser.signIn()
    let signedIn = await browser.get(routes.admin.index.href())
    assert.equal(signedIn.headers.get('Location'), routes.admin.requests.index.href())
  })

  it('sends a percent-encoded /admin to the plain one, where the session cookie goes', async () => {
    let browser = browserOf(app)
    let read = await browser.get('/%61dmin/requests?state=done')
    assert.equal(read.status, 308)
    assert.equal(read.headers.get('Location'), '/admin/requests?state=done')
    assert.equal(read.headers.getSetCookie().length, 0)

    let posted = await browser.post('/adm%69n/sign-out', {})
    assert.equal(posted.status, 308)
    assert.equal(posted.headers.get('Location'), routes.admin.signOut.href())
  })

  it('opens no session on the applicant’s pages', async () => {
    for (let path of [routes.home.href(), routes.request.code.href(), routes.request.sent.href()]) {
      let response = await browserOf(app).get(path)
      let names = response.headers.getSetCookie().map((line) => line.split('=')[0])
      assert.equal(names.includes('ucty_session'), false, path)
    }
  })

  it('follows the page it was headed to, and only within the app', async () => {
    google.answerAs(MARIE)
    let local = await browserOf(app).signIn(routes.admin.settings.href())
    assert.equal(local.headers.get('Location'), routes.admin.settings.href())

    let foreign = await browserOf(app).signIn('//external.test/')
    assert.equal(foreign.headers.get('Location'), routes.admin.requests.index.href())
  })

  it('refuses an account on the domain that is not listed, naming it on the page', async () => {
    google.answerAs(JAKUB)
    let browser = browserOf(app)
    let response = await browser.signIn()

    assert.equal(response.headers.get('Location'), `${routes.admin.signIn.href()}?error=not-admin`)
    let page = await (await browser.get(`${routes.admin.signIn.href()}?error=not-admin`)).text()
    assert.match(page, /jakub\.novak@vednemesicnik\.test/)
    assert.match(page, /nemá přístup do správy/)
    assert.equal((await browser.get(routes.admin.settings.href())).status, 303)
  })

  it('refuses an account off the domain, and one whose address Google did not verify', async () => {
    google.answerAs(PETR)
    let personal = await browserOf(app).signIn()
    assert.equal(personal.headers.get('Location'), `${routes.admin.signIn.href()}?error=domain`)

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
      assert.equal(response.headers.get('Location'), `${routes.admin.signIn.href()}?error=domain`)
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
    assert.equal(response.headers.get('Location'), `${routes.admin.signIn.href()}?error=oauth`)
    assert.deepEqual(errors, ['[auth] Google sign-in did not finish: denied'])
  })

  it('signs out by POST only, rotating the id, and the old one is worthless', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    let signedIn = browser.cookie('ucty_session') ?? ''

    assert.notEqual((await browser.get(routes.admin.signOut.href())).status, 303)

    let token = await browser.csrfToken(routes.admin.settings.href())
    let response = await browser.post(routes.admin.signOut.href(), { _csrf: token })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), `${routes.admin.signIn.href()}?signed-out=1`)
    assert.notEqual(browser.cookie('ucty_session'), signedIn)
    assert.equal(browser.cookie('ucty_signed_in_until'), undefined)

    // The state after leaving says when, once; a reload keeps the state and loses the time.
    let page = await (await browser.get(`${routes.admin.signIn.href()}?signed-out=1`)).text()
    assert.match(page, /Jste odhlášeni/)
    assert.match(page, /Odhlášeno ve?\s\d{1,2}:\d{2}\. Na sdíleném počítači se ještě odhlaste/)
    assert.match(page, /href="https:\/\/accounts\.google\.com\/Logout"/)
    let reload = await (await browser.get(`${routes.admin.signIn.href()}?signed-out=1`)).text()
    assert.match(reload, /Jste odhlášeni/)
    assert.match(reload, /<p data-solo-card-text=""[^>]*>Na sdíleném počítači/)

    // Leaving is not an expiry: the next visit without a session is a plain one.
    let next = await browser.get(routes.admin.settings.href())
    assert.equal(next.status, 303)
    assert.doesNotMatch(next.headers.get('Location') ?? '', /error=/)

    let replay = await app.fetch(
      new Request(new URL(routes.admin.settings.href(), ORIGIN), {
        headers: { Cookie: `ucty_session=${signedIn}` },
      }),
    )
    assert.equal(replay.status, 303)
  })

  it('says the sign-in ran out once, and keeps where the administrator was headed', async () => {
    google.answerAs(MARIE)
    let signedIn = browserOf(app)
    await signedIn.signIn()
    assert.match(signedIn.cookie('ucty_signed_in_until') ?? '', /.+/)

    // Seven days later: no session any more, and the marker has passed.
    let marker = createSignedInUntilCookie({ ...ENVIRONMENT, DATABASE_PATH: databaseFile })
    let browser = browserOf(app)
    browser.keepCookie(
      await marker.serialize(Temporal.Now.instant().subtract({ hours: 1 }).toString()),
    )

    let expired = await browser.get(routes.admin.settings.href())
    assert.equal(expired.status, 303)
    assert.equal(
      expired.headers.get('Location'),
      `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: routes.admin.settings.href(), error: 'expired' })}`,
    )
    assert.equal(browser.cookie('ucty_signed_in_until'), undefined)

    let page = await (await browser.get(`${routes.admin.signIn.href()}?error=expired`)).text()
    assert.match(
      page,
      /<div data-callout="" data-tone="info"[^>]*>Přihlášení vypršelo\. Přihlaste se znovu a\spokračujte tam, kde jste skončili\.<\/div>/,
    )

    let again = await browser.get(routes.admin.settings.href())
    assert.doesNotMatch(again.headers.get('Location') ?? '', /error=/)
  })

  it('drops a form sent after the sign-in ran out and opens its dialog again (20t)', async () => {
    let marker = createSignedInUntilCookie({ ...ENVIRONMENT, DATABASE_PATH: databaseFile })
    let browser = browserOf(app)
    browser.keepCookie(
      await marker.serialize(Temporal.Now.instant().subtract({ hours: 1 }).toString()),
    )
    let dialog = routes.admin.requests.askDecline.href({ id: '12' })

    let refused = await browser.post(
      routes.admin.requests.decline.href({ id: '12' }),
      { reason: 'Ne.' },
      ORIGIN,
      { Referer: `${ORIGIN}${dialog}` },
    )
    assert.equal(refused.status, 303)
    assert.equal(
      refused.headers.get('Location'),
      `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: dialog, error: 'expired' })}`,
    )
    assert.equal(browser.cookie('ucty_signed_in_until'), undefined)
  })

  it('says nothing when the session ended before its time, and forgets the marker', async () => {
    let marker = createSignedInUntilCookie({ ...ENVIRONMENT, DATABASE_PATH: databaseFile })
    let browser = browserOf(app)
    browser.keepCookie(await marker.serialize(Temporal.Now.instant().add({ hours: 24 }).toString()))

    let refused = await browser.get(routes.admin.settings.href())
    assert.equal(refused.status, 303)
    assert.doesNotMatch(refused.headers.get('Location') ?? '', /error=/)
    assert.equal(browser.cookie('ucty_signed_in_until'), undefined)
  })

  it('sends a form sent after the sign-in ended back to the page it was on', async () => {
    let page = `${ORIGIN}${routes.admin.settings.href()}`
    let fromOurs = await browserOf(app).post(routes.admin.signOut.href(), {}, ORIGIN, {
      Referer: page,
    })
    assert.equal(fromOurs.status, 303)
    assert.equal(
      fromOurs.headers.get('Location'),
      `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: routes.admin.settings.href() })}`,
    )

    for (let referer of ['https://external.test/admin/settings', `${ORIGIN}/`, `${ORIGIN}/admin`]) {
      let fromElsewhere = await browserOf(app).post(routes.admin.signOut.href(), {}, ORIGIN, {
        Referer: referer,
      })
      assert.equal(
        fromElsewhere.headers.get('Location'),
        `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: routes.admin.requests.index.href() })}`,
        referer,
      )
    }
  })

  it('refuses a form from another origin or without its token', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    let token = await browser.csrfToken(routes.admin.settings.href())

    let foreign = await browser.post(
      routes.admin.signOut.href(),
      { _csrf: token },
      'https://external.test',
    )
    assert.equal(foreign.status, 403)
    let tokenless = await browser.post(routes.admin.signOut.href(), {})
    assert.equal(tokenless.status, 403)
    /* The router decodes a path before it matches, so an encoded one is sent to the plain one
       before anything acts, and meets CSRF there. */
    let encoded = await browser.post('/%61dmin/sign-out', {})
    assert.equal(encoded.status, 308)
    assert.equal((await browser.get(routes.admin.settings.href())).status, 200)
  })

  it('reads the list on every request: a removed administrator is out at once', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    assert.equal((await browser.get(routes.admin.settings.href())).status, 200)

    let connection = new DatabaseSync(databaseFile)
    try {
      connection
        .prepare('UPDATE administrators SET removed_at = ? WHERE email = ?')
        .run('2026-12-01T08:00:00.000Z', MARIE.email)
      assert.equal((await browser.get(routes.admin.settings.href())).status, 303)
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

describe('the requests', () => {
  let connection: DatabaseSync
  let mailer: FakeMailer

  /** A request whose code was entered at `verifiedAt`, as the applicant's pages leave it. */
  function waiting(fields: {
    email: string
    firstName: string
    lastName: string
    message?: string
    proposed?: string | null
    source?: string | null
    verifiedAt: string
  }): number {
    let row = connection
      .prepare(
        `INSERT INTO requests
           (first_name, last_name, contact_email, kind, message, source, proposed_address,
            created_at, verified_at)
         VALUES (?, ?, ?, 'member', ?, ?, ?, ?, ?) RETURNING id`,
      )
      .get(
        fields.firstName,
        fields.lastName,
        fields.email,
        fields.message ?? null,
        fields.source ?? null,
        fields.proposed === undefined ? 'petr.maly@vednemesicnik.test' : fields.proposed,
        fields.verifiedAt,
        fields.verifiedAt,
      ) as { id: number }
    return row.id
  }

  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ucty-requests-'))
    databaseFile = join(directory, 'ucty.sqlite')
    google = createFakeGoogle(MARIE)
    mailer = createFakeMailer()
    app = await createUcty(
      { ...ENVIRONMENT, DATABASE_PATH: databaseFile },
      { fakeGoogle: google, mailer: mailer.send },
    )
    connection = new DatabaseSync(databaseFile)
  })

  after(async () => {
    connection.close()
    await app.close()
    await rm(directory, { force: true, recursive: true })
  })

  it('lists the waiting requests oldest first, never an unverified one, and counts them in the panel', async () => {
    waiting({
      email: 'jana.novakova@external.test',
      firstName: 'Jana',
      lastName: 'Nováková',
      verifiedAt: '2026-12-02T08:00:00.000Z',
    })
    waiting({
      email: 'petr.maly@external.test',
      firstName: 'Petr',
      lastName: 'Malý',
      verifiedAt: '2026-11-30T20:14:00.000Z',
    })
    connection
      .prepare(
        `INSERT INTO requests (first_name, last_name, contact_email, kind, created_at)
         VALUES ('Eva', 'Svobodová', 'eva.svobodova@external.test', 'member', ?)`,
      )
      .run('2026-12-01T08:00:00.000Z')
    let browser = browserOf(app)
    await browser.signIn()

    let body = await (await browser.get(routes.admin.requests.index.href())).text()

    assert.ok(body.indexOf('Petr Malý') < body.indexOf('Jana Nováková'))
    assert.doesNotMatch(body, /Svobodová/)
    assert.match(body, /30\. 11\. 2026/)
    assert.match(body, /aria-current="page"[^>]*>Žádosti<span[^>]*>2<\/span>/)
    // A line divides Nastavení from Žádosti in the column and in the phone's menu alike.
    let separated =
      /Žádosti<span[^>]*>2<\/span><\/a><span role="separator"[^>]*><\/span><a[^>]*>Nastavení/g
    assert.equal(body.match(separated)?.length, 2)

    let done = await (await browser.get(`${routes.admin.requests.index.href()}?state=done`)).text()
    assert.match(done, /Žádná žádost ve stavu Založeno/)
    let unknown = await (
      await browser.get(`${routes.admin.requests.index.href()}?state=anything`)
    ).text()
    assert.match(unknown, /Petr Malý/)
  })

  it('shows one request, without the facts it has no value for, and 404 for any other', async () => {
    let id = waiting({
      email: 'olena.kovalchuk@external.test',
      firstName: 'Олена',
      lastName: 'Ковальчук',
      proposed: null,
      verifiedAt: '2026-12-02T17:05:00.000Z',
    })
    let browser = browserOf(app)
    await browser.signIn()

    let page = await browser.get(routes.admin.requests.show.href({ id: id }))
    let body = await page.text()

    assert.equal(page.status, 200)
    assert.match(body, /Олена Ковальчук/)
    assert.match(
      body,
      /href="\/admin\/requests"[^>]*><span aria-hidden="true">‹<\/span><span>Žádosti</,
    )
    assert.match(body, /od 2\. 12\. 2026/)
    assert.match(body, /Z\u00a0tohoto jména ji navrhnout nelze\./)
    assert.match(body, /vzoru jmeno\.prijmeni/)
    assert.doesNotMatch(body, /Odkud žádost přišla|Zpráva/)
    assert.match(
      body,
      /2\. 12\. 2026, 18:05<\/span><span data-history-event="" class="rmxc-[^"]+">Kontaktní e-mail ověřen kódem/,
    )
    assert.match(
      body,
      /href="https:\/\/admin\.google\.com\/ac\/users" rel="noopener" target="_blank"/,
    )
    // _Zamítnout_ refuses a request, so it is a ghost in the danger tone.
    assert.match(body, /data-tone="danger" data-variant="ghost"[^>]*>Zamítnout<\/a>/)
    assert.equal((await browser.get(routes.admin.requests.show.href({ id: '9999' }))).status, 404)
    assert.equal((await browser.get(routes.admin.requests.show.href({ id: 'abc' }))).status, 404)
    /* Past `Number.MAX_SAFE_INTEGER`, the address would name another id than it says. */
    assert.equal(
      (await browser.get(routes.admin.requests.show.href({ id: '9007199254740993' }))).status,
      404,
    )
  })

  it('corrects the name in a dialog, computes the address again and says so once', async () => {
    let id = waiting({
      email: 'lucie.dvorakova@external.test',
      firstName: 'Petr',
      lastName: 'Mlaý',
      message: 'Jsem ve spolku od září.',
      source: 'schuzky',
      verifiedAt: '2026-11-30T20:14:00.000Z',
    })
    let browser = browserOf(app)
    await browser.signIn()

    let dialog = await (
      await browser.get(routes.admin.requests.askCorrectName.href({ id: id }))
    ).text()
    assert.match(dialog, /role="dialog"/)
    assert.match(dialog, /value="Mlaý"/)
    assert.doesNotMatch(dialog, /maxlength/i)

    let token = await browser.csrfToken(routes.admin.requests.askCorrectName.href({ id: id }))
    let empty = await browser.post(routes.admin.requests.correctName.href({ id: id }), {
      _csrf: token,
      firstName: 'Petr',
      lastName: '  ',
    })
    assert.equal(empty.status, 422)
    assert.match(await empty.text(), /Napište příjmení\./)

    let long = await browser.post(routes.admin.requests.correctName.href({ id: id }), {
      _csrf: token,
      firstName: 'P'.repeat(61),
      lastName: 'Malý',
    })
    assert.equal(long.status, 422)
    assert.match(await long.text(), /Zkraťte jméno na nejvýš 60 znaků\./)

    let saved = await browser.post(routes.admin.requests.correctName.href({ id: id }), {
      _csrf: token,
      firstName: 'Petr',
      lastName: 'Malý',
    })
    assert.equal(saved.status, 303)
    assert.equal(saved.headers.get('Location'), routes.admin.requests.show.href({ id: id }))

    let after = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.match(after, /Jméno je opravené\./)
    assert.match(after, /petr\.maly@vednemesicnik\.test/)
    assert.match(
      after,
      /Opraveno jméno<span data-history-who="" class="rmxc-[^"]+"> · Marie Horáková/,
    )
    assert.match(after, /Ze Schůzek/)
    assert.match(after, /Jsem ve spolku od září\./)
    assert.doesNotMatch(
      await (await browser.get(routes.admin.requests.show.href({ id: id }))).text(),
      /Jméno je opravené/,
    )

    let again = await browser.post(routes.admin.requests.correctName.href({ id: id }), {
      _csrf: token,
      firstName: 'Petr',
      lastName: 'Malý',
    })
    assert.equal(again.status, 303)
    let unchanged = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.doesNotMatch(unchanged, /Jméno je opravené/)
    assert.equal([...unchanged.matchAll(/Opraveno jméno/g)].length, 1)
  })

  it('corrects no name once the request was decided, and says who decided', async () => {
    /* A row whose `created_address` is set; the page shows none. */
    let id = waiting({
      email: 'karel.novy@external.test',
      firstName: 'Karel',
      lastName: 'Nový',
      verifiedAt: '2026-11-30T20:14:00.000Z',
    })
    let administrator = connection
      .prepare('SELECT id FROM administrators WHERE email = ?')
      .get(MARIE.email) as { id: number }
    connection
      .prepare('UPDATE requests SET done_at = ?, created_address = ?, decided_by = ? WHERE id = ?')
      .run('2026-12-03T08:12:00.000Z', 'karel.novy@vednemesicnik.test', administrator.id, id)
    let browser = browserOf(app)
    await browser.signIn()

    let dialog = await browser.get(routes.admin.requests.askCorrectName.href({ id: id }))
    assert.equal(dialog.headers.get('Location'), routes.admin.requests.show.href({ id: id }))
    let token = await browser.csrfToken(routes.admin.requests.show.href({ id: id }))
    let refused = await browser.post(routes.admin.requests.correctName.href({ id: id }), {
      _csrf: token,
      firstName: 'Karel',
      lastName: 'Starý',
    })
    assert.equal(refused.headers.get('Location'), routes.admin.requests.show.href({ id: id }))
    assert.match(
      await (await browser.get(routes.admin.requests.show.href({ id: id }))).text(),
      /Žádost už je vyřízená\./,
    )
    let invalid = await browser.post(routes.admin.requests.correctName.href({ id: id }), {
      _csrf: token,
      firstName: 'Karel',
      lastName: '',
    })
    assert.equal(invalid.status, 303)
    assert.equal(invalid.headers.get('Location'), routes.admin.requests.show.href({ id: id }))

    let body = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.match(body, /Karel Nový/)
    assert.match(body, /Vyřízeno<\/dt><dd>3\. 12\. 2026 v\u00a09:12 · Marie Horáková/)
    assert.doesNotMatch(body, /Opravit jméno|Admin konzoli|Navržená adresa/)
    assert.doesNotMatch(body, /karel\.novy@vednemesicnik\.test|Adresa založeného účtu/)
  })

  it('marks a request done without asking for an address and tells the applicant once', async () => {
    let id = waiting({
      email: 'tomas.kral@external.test',
      firstName: 'Tomáš',
      lastName: 'Král',
      proposed: 'tomas.kral@vednemesicnik.test',
      verifiedAt: '2026-12-01T09:00:00.000Z',
    })
    let browser = browserOf(app)
    await browser.signIn()
    let sentBefore = mailer.sent.length

    let page = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.match(page, new RegExp(`href="${routes.admin.requests.askMarkDone.href({ id })}"`))
    assert.match(page, new RegExp(`href="${routes.admin.requests.askDecline.href({ id })}"`))

    let dialog = await (
      await browser.get(routes.admin.requests.askMarkDone.href({ id: id }))
    ).text()
    assert.match(dialog, /role="dialog"/)
    assert.match(dialog, /Rozhodnutí nejde později změnit\./)
    assert.match(
      dialog,
      /Aplikace odešle e-mail o\u00a0založení účtu na tomas\.kral@external\.test\./,
    )
    assert.doesNotMatch(dialog, /<input(?![^>]*name="_csrf")|<textarea/)
    assert.match(
      dialog,
      new RegExp(
        `<a autofocus[^>]*href="${routes.admin.requests.show.href({ id })}"[^>]*>Zrušit</a>`,
      ),
    )
    assert.match(dialog, /Označit a\u00a0poslat e-mail/)
    // `20d` waits through the island: the same row as served, its submit marked (09150jo4).
    assert.match(
      dialog,
      /<button[^>]*data-own-wait[^>]*data-size="sm" data-tone="primary" data-variant="solid"[^>]*>Označit a\u00a0poslat e-mail</,
    )
    assert.match(dialog, /<span role="status" class="vdm-sr-only"><\/span>/)

    let token = await browser.csrfToken(routes.admin.requests.askMarkDone.href({ id: id }))
    let marked = await browser.post(routes.admin.requests.markDone.href({ id: id }), {
      _csrf: token,
    })
    assert.equal(marked.status, 303)
    assert.equal(marked.headers.get('Location'), routes.admin.requests.show.href({ id: id }))
    assert.equal(mailer.sent.length, sentBefore + 1)
    let message = mailer.sent.at(-1)
    assert.equal(message?.to, 'tomas.kral@external.test')
    assert.equal(message?.replyTo, MARIE.email)
    assert.equal(message?.subject, 'Váš účet na doméně spolku je založený')
    assert.doesNotMatch(message?.htmlBody ?? '', /@vednemesicnik/)

    let done = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.match(done, /Žádost je označená jako založená a\u00a0e-mail byl odeslán\./)
    assert.match(done, /href="\/admin\/requests\?state=done"[^>]*><span aria-hidden="true">‹/)
    assert.match(done, /Vyřízeno<\/dt><dd>/)
    assert.doesNotMatch(done, /Adresa založeného účtu/)
    assert.match(done, /E-mail o\u00a0založení účtu odeslán/)
    assert.match(
      done,
      /Žádost označena jako založená<span data-history-who="" class="rmxc-[^"]+"> · Marie Horáková/,
    )
    assert.doesNotMatch(done, /Navržená adresa|Admin konzoli|Opravit jméno|nepodařilo/i)

    let second = await browser.post(routes.admin.requests.decline.href({ id: id }), {
      _csrf: token,
      reason: 'Ne.',
    })
    assert.equal(second.headers.get('Location'), routes.admin.requests.show.href({ id: id }))
    assert.match(
      await (await browser.get(routes.admin.requests.show.href({ id: id }))).text(),
      /Žádost už je vyřízená\./,
    )
    assert.equal(mailer.sent.length, sentBefore + 1)
    assert.equal(
      (await browser.get(routes.admin.requests.askMarkDone.href({ id: id }))).headers.get(
        'Location',
      ),
      routes.admin.requests.show.href({ id: id }),
    )
    assert.match(
      await (await browser.get(`${routes.admin.requests.index.href()}?state=done`)).text(),
      /Tomáš Král/,
    )
  })

  it('declines a request with the reason sent word for word', async () => {
    let id = waiting({
      email: 'tereza.mala@external.test',
      firstName: 'Tereza',
      lastName: 'Malá',
      verifiedAt: '2026-11-24T09:02:00.000Z',
    })
    let browser = browserOf(app)
    await browser.signIn()
    let token = await browser.csrfToken(routes.admin.requests.askDecline.href({ id: id }))

    let empty = await browser.post(routes.admin.requests.decline.href({ id: id }), {
      _csrf: token,
      reason: ' \n ',
    })
    assert.equal(empty.status, 422)
    assert.match(await empty.text(), /Napište důvod pro žadatele\./)
    let long = await browser.post(routes.admin.requests.decline.href({ id: id }), {
      _csrf: token,
      reason: 'a'.repeat(1001),
    })
    assert.equal(long.status, 422)
    let longBody = await long.text()
    assert.match(longBody, /Zkraťte důvod na nejvýš 1\u00a0000 znaků\./)
    assert.match(longBody, new RegExp(`>${'a'.repeat(1001)}</textarea>`))
    assert.match(
      longBody,
      /<button[^>]*data-own-wait[^>]*data-size="sm" data-tone="danger" data-variant="solid"[^>]*>Zamítnout a\u00a0poslat e-mail</,
    )

    let declined = await browser.post(routes.admin.requests.decline.href({ id: id }), {
      _csrf: token,
      reason: 'V evidenci členů vás nenacházíme.\r\n<b>Napište</b> nám.',
    })
    assert.equal(declined.status, 303)
    let message = mailer.sent.at(-1)
    assert.equal(message?.to, 'tereza.mala@external.test')
    assert.match(message?.htmlBody ?? '', /nenacházíme\.\n&lt;b&gt;Napište&lt;\/b&gt; nám\.<\/p>/)

    let page = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.match(page, /Žádost je zamítnutá a\u00a0e-mail byl odeslán\./)
    assert.match(page, /href="\/admin\/requests\?state=declined"[^>]*><span aria-hidden="true">‹/)
    assert.match(page, /Důvod zamítnutí<\/dt>/)
    assert.match(page, /nenacházíme\.\n&lt;b&gt;Napište&lt;\/b&gt; nám\./)
    assert.match(
      page,
      /Žádost zamítnuta<span data-history-who="" class="rmxc-[^"]+"> · Marie Horáková/,
    )
    assert.match(page, /E-mail o\u00a0zamítnutí žádosti odeslán/)
  })

  it('keeps the decision when its e-mail fails, and sends it again once', async () => {
    let id = waiting({
      email: 'jiri.modry@external.test',
      firstName: 'Jiří',
      lastName: 'Modrý',
      proposed: 'jiri.modry@vednemesicnik.test',
      verifiedAt: '2026-12-01T10:00:00.000Z',
    })
    let open = waiting({
      email: 'hana.seda@external.test',
      firstName: 'Hana',
      lastName: 'Šedá',
      verifiedAt: '2026-12-01T10:00:00.000Z',
    })
    let browser = browserOf(app)
    await browser.signIn()
    let token = await browser.csrfToken(routes.admin.requests.askMarkDone.href({ id: id }))
    let sentBefore = mailer.sent.length

    mailer.fail(true)
    try {
      await browser.post(routes.admin.requests.markDone.href({ id: id }), { _csrf: token })
      let failed = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
      assert.match(
        failed,
        /role="alert"[^>]*>.*Žádost je označená jako založená, ale e-mail se nepodařilo odeslat\./s,
      )
      assert.match(failed, /aria-label="Zavřít hlášku"/)
      assert.match(failed, /E-mail o\u00a0založení účtu se nepodařilo odeslat/)
      assert.match(
        failed,
        new RegExp(
          `<form action="${routes.admin.requests.resendMail.href({ id })}" data-callout-actions="" method="post"[^>]*><input name="_csrf" type="hidden"`,
        ),
      )
      assert.match(
        failed,
        /<button[^>]*data-own-wait[^>]*data-size="sm" data-tone="neutral" data-variant="outline"[^>]*>Poslat znovu</,
      )
      assert.match(failed, /Nepodařilo se odeslat e-mail o\u00a0založení účtu/)
      assert.equal(
        (await browser.get(`${routes.admin.requests.index.href()}?state=done`)).status,
        200,
      )

      await browser.post(routes.admin.requests.resendMail.href({ id: id }), { _csrf: token })
      let again = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
      assert.match(again, /Zkuste e-mail poslat později\. Ani tentokrát se ho nepodařilo odeslat\./)
      assert.equal(
        [...again.matchAll(/Nepodařilo se odeslat e-mail o\u00a0založení účtu/g)].length,
        2,
      )
    } finally {
      mailer.fail(false)
    }

    await browser.post(routes.admin.requests.resendMail.href({ id: id }), { _csrf: token })
    assert.equal(mailer.sent.length, sentBefore + 1)
    assert.match(mailer.sent.at(-1)?.idempotencyKey ?? '', new RegExp(`^ucty-done:${id}:`))
    let sent = await (await browser.get(routes.admin.requests.show.href({ id: id }))).text()
    assert.match(sent, /E-mail o\u00a0založení účtu byl odeslán\./)
    assert.match(sent, /E-mail o\u00a0založení účtu odeslán/)
    assert.doesNotMatch(sent, /se nepodařilo odeslat<\/strong>|\/resend"/)

    await browser.post(routes.admin.requests.resendMail.href({ id: id }), { _csrf: token })
    await browser.post(routes.admin.requests.resendMail.href({ id: open }), { _csrf: token })
    assert.equal(mailer.sent.length, sentBefore + 1)
    assert.doesNotMatch(
      await (await browser.get(routes.admin.requests.show.href({ id: open }))).text(),
      /odeslán/,
    )
  })

  it('decides nothing without a sign-in or without the form’s token', async () => {
    let id = waiting({
      email: 'alena.mala@external.test',
      firstName: 'Alena',
      lastName: 'Malá',
      verifiedAt: '2026-12-01T10:00:00.000Z',
    })
    let stranger = await browserOf(app).post(routes.admin.requests.decline.href({ id: id }), {
      reason: 'Ne.',
    })
    assert.equal(stranger.status, 303)
    assert.match(stranger.headers.get('Location') ?? '', /^\/admin\/sign-in\?/)

    let browser = browserOf(app)
    await browser.signIn()
    let tokenless = await browser.post(routes.admin.requests.decline.href({ id: id }), {
      reason: 'Ne.',
    })
    assert.equal(tokenless.status, 403)
    assert.match(
      await (await browser.get(routes.admin.requests.show.href({ id: id }))).text(),
      /Čeká/,
    )
  })

  it('decides nothing at a percent-encoded path: it is sent to the plain one first', async () => {
    let id = waiting({
      email: 'eva.cerna@external.test',
      firstName: 'Eva',
      lastName: 'Černá',
      verifiedAt: '2026-12-01T11:00:00.000Z',
    })
    let browser = browserOf(app)
    await browser.signIn()
    let encoded = await browser.post(`/%61dmin/requests/${id}/done`, {})
    assert.equal(encoded.status, 308)
    assert.equal(encoded.headers.get('Location'), routes.admin.requests.markDone.href({ id }))
    assert.match(await (await browser.get(routes.admin.requests.show.href({ id }))).text(), /Čeká/)
  })

  it('lets nobody without a sign-in see a request', async () => {
    let response = await browserOf(app).get(routes.admin.requests.show.href({ id: '1' }))
    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/admin\/sign-in\?/)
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
        assert.equal((await browser.get(routes.admin.settings.href())).status, 200)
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
          new Request(new URL(routes.admin.settings.href(), ORIGIN), {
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
      let start = await browser.get(routes.admin.google.start.href())
      assert.equal(start.headers.get('Location'), `${routes.admin.signIn.href()}?error=oauth`)
      let callback = await browser.get(`${routes.admin.google.callback.href()}?code=x&state=y`)
      assert.equal(callback.headers.get('Location'), `${routes.admin.signIn.href()}?error=oauth`)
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
      let start = await browser.get(
        `${routes.admin.google.start.href()}?${new URLSearchParams({ redirectTo: routes.admin.settings.href() })}`,
      )
      let location = new URL(start.headers.get('Location') ?? '')
      assert.equal(location.hostname, 'accounts.google.com')
      assert.ok(location.searchParams.get('state'))
      assert.equal(location.searchParams.get('code_challenge_method'), 'S256')
      assert.equal(location.searchParams.get('hd'), 'vednemesicnik.test')
      assert.equal(
        location.searchParams.get('redirect_uri'),
        `${ORIGIN}${routes.admin.google.callback.href()}`,
      )

      let forged = await browserOf(app).get(
        `${routes.admin.google.callback.href()}?code=x&state=forged`,
      )
      assert.equal(forged.headers.get('Location'), `${routes.admin.signIn.href()}?error=oauth`)
    } finally {
      await app.close()
    }
  })
})
