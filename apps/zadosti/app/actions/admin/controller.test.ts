import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, before, describe, it } from 'remix/test'

import {
  createTestBrowser,
  type TestBrowser,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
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
import { createZadosti, type Zadosti } from '../../zadosti.server.ts'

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

/** A browser with a cookie jar, following no redirect, that signs in through the fake Google. */
function browserOf(app: Zadosti): TestBrowser {
  return createTestBrowser({
    fetch: (request) => app.fetch(request),
    origin: ORIGIN,
    signIn: {
      google,
      page: routes.admin.signIn.href(),
      start: routes.admin.google.start.href(),
    },
  })
}

/** The way to Google without a click, coming back to `redirectTo`. */
function silentAddress(redirectTo: string): string {
  return `${routes.admin.google.start.href()}?${new URLSearchParams({ silent: '1', redirectTo })}`
}

let directory: string
let databaseFile: string
let google: ReturnType<typeof createFakeGoogle>
let app: Zadosti

describe('the administrators’ sign-in', () => {
  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'zadosti-admin-'))
    databaseFile = join(directory, 'zadosti.sqlite')
    google = createFakeGoogle(MARIE)
    app = await createZadosti(
      { ...ENVIRONMENT, DATABASE_PATH: databaseFile },
      { fakeGoogle: google },
    )
  })

  after(async () => {
    await app.close()
    await rm(directory, { force: true, recursive: true })
  })

  it('sends a visitor without a session to Google silently, keeping where they were headed', async () => {
    let response = await browserOf(app).get(routes.admin.settings.index.href())

    assert.equal(response.status, 303)
    assert.equal(
      response.headers.get('Location'),
      silentAddress(routes.admin.settings.index.href()),
    )
  })

  it('lets a listed administrator in, rotating the id, and lands on the requests', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    let signIn = await (await browser.get(routes.admin.signIn.href())).text()
    // The sign-in is one step that explains itself: the manual is linked from the panel only.
    assert.doesNotMatch(signIn, /href="\/manual/)
    let before = browser.cookie('zadosti_session')

    let response = await browser.signIn()
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.admin.requests.index.href())
    assert.notEqual(browser.cookie('zadosti_session'), before)
    let session = response.headers
      .getSetCookie()
      .find((line) => line.startsWith('zadosti_session='))
    assert.match(session ?? '', /; Path=\/(;|$)/)

    let landing = await browser.get(routes.admin.requests.index.href())
    assert.equal(landing.status, 200)
    assert.match(await landing.text(), /Žádná žádost nečeká/)

    let settings = await browser.get(routes.admin.settings.index.href())
    let body = await settings.text()
    assert.equal(settings.status, 200)
    assert.match(body, /Marie Horáková/)
    assert.equal(
      [...body.matchAll(/>marie\.horakova<wbr\s*\/?><span[^>]*>@vednemesicnik/g)].length,
      2,
    )
    assert.match(body, /Mění Nastavení a\u00a0vždy může rozhodovat o\u00a0žádostech o\u00a0účet\./)
    assert.match(body, /bez skupiny/)
    assert.match(body, /Rozhodovat může jen správce\./)
    /* No membership service in this deployment: no group can be set, so no _Upravit_. */
    assert.match(body, /Skupiny zatím nejde nastavit\./)
    assert.doesNotMatch(body, /\/settings\/account\/group/)
    assert.match(body, /Vždy se používá adresa správce\./)
    assert.doesNotMatch(body, /ADMIN_EMAIL/)
    assert.doesNotMatch(body, /Přidáno|Správci|Odebrat|Změnit/)
    assert.match(body, /Odhlásit se/)
    // Manuál stands under Odhlásit se, in the column and in the menu (30a).
    assert.equal(
      body.match(/Odhlásit se<\/button><\/form><a data-panel-manual="" href="\/manual"/g)?.length,
      2,
    )
    // Outside production the foot's last line says so and links nothing, in the column and in
    // the menu (2h61bu5l).
    assert.equal([...body.matchAll(/<span [^>]*>Vývojové prostředí<\/span>/g)].length, 2)
    for (let [, id] of body.matchAll(/<section aria-labelledby="([^"]+)"/g)) {
      assert.match(body, new RegExp(`<h2 id="${id}"[^>]*>`), id)
    }
    assert.equal([...body.matchAll(/<section aria-labelledby=/g)].length, 3)
  })

  it('leads / to the requests, and on to the sign-in for a visitor without a session', async () => {
    let browser = browserOf(app)
    let admin = await browser.get(routes.admin.index.href())
    assert.equal(admin.status, 303)
    assert.equal(admin.headers.get('Location'), routes.admin.requests.index.href())
    let list = await browser.get(routes.admin.requests.index.href())
    assert.equal(list.status, 303)
    assert.match(list.headers.get('Location') ?? '', /^\/sign-in\/google\?silent=1&/)

    google.answerAs(MARIE)
    await browser.signIn()
    let signedIn = await browser.get(routes.admin.index.href())
    assert.equal(signedIn.headers.get('Location'), routes.admin.requests.index.href())
  })

  it('sends the paths under /admin from before the move to the root, with their query', async () => {
    let browser = browserOf(app)
    let read = await browser.get('/admin/requests?state=done')
    assert.equal(read.status, 308)
    assert.equal(read.headers.get('Location'), '/requests?state=done')
    assert.equal(read.headers.getSetCookie().length, 0)

    let posted = await browser.post('/adm%69n/sign-out', {})
    assert.equal(posted.status, 308)
    assert.equal(posted.headers.get('Location'), routes.admin.signOut.href())
  })

  it('sends the form’s paths from before the move under /form/account, with their query', async () => {
    let browser = browserOf(app)
    let fromSchuzky = await browser.get('/?from=schuzky')
    assert.equal(fromSchuzky.status, 308)
    assert.equal(fromSchuzky.headers.get('Location'), '/form/account?from=schuzky')
    assert.equal((await browser.get('/code')).headers.get('Location'), '/form/account/code')
    assert.equal((await browser.get('/sent')).headers.get('Location'), '/form/account/sent')
  })

  it('opens no session on the applicant’s pages', async () => {
    for (let path of [
      routes.form.account.index.href(),
      routes.form.account.code.href(),
      routes.form.account.sent.href(),
    ]) {
      let response = await browserOf(app).get(path)
      let names = response.headers.getSetCookie().map((line) => line.split('=')[0])
      assert.equal(names.includes('zadosti_session'), false, path)
    }
  })

  it('opens no session on a public form whose first segment is percent-encoded', async () => {
    /* The router decodes `/%66orm/account` to the form before it matches; the session's scope
       reads the segment decoded too, so a raw prefix check cannot be slipped past. */
    let form = await browserOf(app).get('/%66orm/account')
    assert.equal(form.status, 200)
    assert.match(await form.text(), /<title>Žádost o účet · Žádosti<\/title>/)
    for (let path of ['/%66orm/account', '/f%6Frm/account/code']) {
      let response = await browserOf(app).get(path)
      assert.deepEqual(response.headers.getSetCookie(), [], path)
    }
  })

  it('follows the page it was headed to, and only within the app', async () => {
    let local = await browserOf(app).signIn(MARIE, routes.admin.settings.index.href())
    assert.equal(local.headers.get('Location'), routes.admin.settings.index.href())

    let foreign = await browserOf(app).signIn(MARIE, '//external.test/')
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
    assert.equal((await browser.get(routes.admin.settings.index.href())).status, 303)
  })

  it('refuses an account off the domain, and one whose address Google did not verify', async () => {
    google.answerAs(PETR)
    let personal = await browserOf(app).signIn()
    assert.equal(personal.headers.get('Location'), `${routes.admin.signIn.href()}?error=domain`)

    let unverified = createFakeGoogle(MARIE)
    let other = await createZadosti(
      { ...ENVIRONMENT, DATABASE_PATH: ':memory:' },
      {
        fakeGoogle: {
          answer: () => ({ ...(unverified.answer() as object), email_verified: false }),
          silentAnswer: () => 'login_required',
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
    let signedIn = browser.cookie('zadosti_session') ?? ''

    assert.notEqual((await browser.get(routes.admin.signOut.href())).status, 303)

    let token = await browser.csrfToken(routes.admin.settings.index.href())
    let response = await browser.post(routes.admin.signOut.href(), { _csrf: token })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), `${routes.admin.signIn.href()}?signed-out=1`)
    assert.notEqual(browser.cookie('zadosti_session'), signedIn)
    assert.equal(browser.cookie('zadosti_signed_in_until'), undefined)

    // The state after leaving says when, once; a reload keeps the state and loses the time.
    let page = await (await browser.get(`${routes.admin.signIn.href()}?signed-out=1`)).text()
    assert.match(page, /Jste odhlášeni/)
    assert.match(page, /Odhlášeno ve?\s\d{1,2}:\d{2}\. Na sdíleném počítači se ještě odhlaste/)
    assert.match(page, /href="https:\/\/accounts\.google\.com\/Logout"/)
    let reload = await (await browser.get(`${routes.admin.signIn.href()}?signed-out=1`)).text()
    assert.match(reload, /Jste odhlášeni/)
    assert.match(reload, /<p data-solo-card-text=""[^>]*>Na sdíleném počítači/)

    // Leaving is not an expiry: the next visit without a session is a plain one.
    let next = await browser.get(routes.admin.settings.index.href())
    assert.equal(next.status, 303)
    assert.doesNotMatch(next.headers.get('Location') ?? '', /error=/)

    let replay = await app.fetch(
      new Request(new URL(routes.admin.settings.index.href(), ORIGIN), {
        headers: { Cookie: `zadosti_session=${signedIn}` },
      }),
    )
    assert.equal(replay.status, 303)
  })

  it('says the sign-in ran out once, and keeps where the administrator was headed', async () => {
    google.answerAs(MARIE)
    let signedIn = browserOf(app)
    await signedIn.signIn()
    assert.match(signedIn.cookie('zadosti_signed_in_until') ?? '', /.+/)

    // Seven days later: no session any more, and the marker has passed.
    let marker = createSignedInUntilCookie({ ...ENVIRONMENT, DATABASE_PATH: databaseFile })
    let browser = browserOf(app)
    browser.keepCookie(
      await marker.serialize(Temporal.Now.instant().subtract({ hours: 1 }).toString()),
    )

    let expired = await browser.get(routes.admin.settings.index.href())
    assert.equal(expired.status, 303)
    assert.equal(
      expired.headers.get('Location'),
      `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: routes.admin.settings.index.href(), error: 'expired' })}`,
    )
    assert.equal(browser.cookie('zadosti_signed_in_until'), undefined)

    let page = await (await browser.get(`${routes.admin.signIn.href()}?error=expired`)).text()
    assert.match(
      page,
      /<div data-callout="" data-tone="info"[^>]*>Přihlášení vypršelo\. Přihlaste se znovu a\spokračujte tam, kde jste skončili\.<\/div>/,
    )

    let again = await browser.get(routes.admin.settings.index.href())
    assert.doesNotMatch(again.headers.get('Location') ?? '', /error=/)
  })

  it('drops a form sent after the sign-in ran out and opens its dialog again (20t)', async () => {
    let marker = createSignedInUntilCookie({ ...ENVIRONMENT, DATABASE_PATH: databaseFile })
    let browser = browserOf(app)
    browser.keepCookie(
      await marker.serialize(Temporal.Now.instant().subtract({ hours: 1 }).toString()),
    )
    let dialog = routes.admin.requests.askDecline.href({ id: newRowId() })

    let refused = await browser.post(
      routes.admin.requests.decline.href({ id: newRowId() }),
      { reason: 'Ne.' },
      ORIGIN,
      { Referer: `${ORIGIN}${dialog}` },
    )
    assert.equal(refused.status, 303)
    assert.equal(
      refused.headers.get('Location'),
      `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: dialog, error: 'expired' })}`,
    )
    assert.equal(browser.cookie('zadosti_signed_in_until'), undefined)
  })

  it('says nothing when the session ended before its time, and forgets the marker', async () => {
    let marker = createSignedInUntilCookie({ ...ENVIRONMENT, DATABASE_PATH: databaseFile })
    let browser = browserOf(app)
    browser.keepCookie(await marker.serialize(Temporal.Now.instant().add({ hours: 24 }).toString()))

    let refused = await browser.get(routes.admin.settings.index.href())
    assert.equal(refused.status, 303)
    assert.doesNotMatch(refused.headers.get('Location') ?? '', /error=/)
    assert.equal(browser.cookie('zadosti_signed_in_until'), undefined)
  })

  it('sends a form sent after the sign-in ended back to the page it was on', async () => {
    let page = `${ORIGIN}${routes.admin.settings.index.href()}`
    let fromOurs = await browserOf(app).post(routes.admin.signOut.href(), {}, ORIGIN, {
      Referer: page,
    })
    assert.equal(fromOurs.status, 303)
    assert.equal(
      fromOurs.headers.get('Location'),
      silentAddress(routes.admin.settings.index.href()),
    )

    /* Every path of the app has a page above it, the root at last, so only another site's falls
       back to the requests. */
    for (let referer of ['https://external.test/settings', 'not an address']) {
      let fromElsewhere = await browserOf(app).post(routes.admin.signOut.href(), {}, ORIGIN, {
        Referer: referer,
      })
      assert.equal(
        fromElsewhere.headers.get('Location'),
        silentAddress(routes.admin.requests.index.href()),
        referer,
      )
    }
  })

  it('refuses a form from another origin or without its token', async () => {
    google.answerAs(MARIE)
    let browser = browserOf(app)
    await browser.signIn()
    let token = await browser.csrfToken(routes.admin.settings.index.href())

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
    assert.equal((await browser.get(routes.admin.settings.index.href())).status, 200)
  })

  it('gives the applicant’s page no session', async () => {
    let response = await browserOf(app).get(routes.form.account.index.href())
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
  }): string {
    let id = newRowId()
    connection
      .prepare(
        `INSERT INTO requests
           (id, first_name, last_name, contact_email, kind, account_role, message, source,
            proposed_address, created_at, verified_at)
         VALUES (?, ?, ?, ?, 'account', 'member', ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        fields.firstName,
        fields.lastName,
        fields.email,
        fields.message ?? null,
        fields.source ?? null,
        fields.proposed === undefined ? 'petr.maly@vednemesicnik.test' : fields.proposed,
        fields.verifiedAt,
        fields.verifiedAt,
      )
    return id
  }

  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'zadosti-requests-'))
    databaseFile = join(directory, 'zadosti.sqlite')
    google = createFakeGoogle(MARIE)
    mailer = createFakeMailer()
    app = await createZadosti(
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
        `INSERT INTO requests
           (id, first_name, last_name, contact_email, kind, account_role, created_at)
         VALUES (?, 'Eva', 'Svobodová', 'eva.svobodova@external.test', 'account', 'member', ?)`,
      )
      .run(newRowId(), '2026-12-01T08:00:00.000Z')
    let browser = browserOf(app)
    await browser.signIn()

    let body = await (await browser.get(routes.admin.requests.index.href())).text()

    assert.ok(body.indexOf('Petr Malý') < body.indexOf('Jana Nováková'))
    assert.doesNotMatch(body, /Svobodová/)
    assert.match(body, /30\. 11\. 2026/)
    assert.match(body, /aria-current="page"[^>]*>Žádosti o\u00a0účet<span[^>]*>2<\/span>/)
    // A line divides Nastavení from Žádosti o účet in the column and in the phone's menu alike.
    let separated =
      /Žádosti o\u00a0účet<span[^>]*>2<\/span><\/a><span role="separator"[^>]*><\/span><a[^>]*>Nastavení/g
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
      /href="\/requests\?kind=account"[^>]*><span aria-hidden="true">‹<\/span><span>Žádosti o\u00a0účet</,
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
    /* An ID no row has, and addresses that are no ID at all. */
    for (let other of [newRowId(), '9999', 'abc', `${id}x`]) {
      assert.equal((await browser.get(routes.admin.requests.show.href({ id: other }))).status, 404)
    }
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
    connection
      .prepare(
        `INSERT INTO people (id, email, display_name, first_seen_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (email) DO NOTHING`,
      )
      .run(newRowId(), MARIE.email, MARIE.name, '2026-12-01T08:00:00.000Z')
    let administrator = connection
      .prepare('SELECT id FROM people WHERE email = ?')
      .get(MARIE.email) as { id: string }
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
    assert.match(
      done,
      /href="\/requests\?kind=account&amp;state=done"[^>]*><span aria-hidden="true">‹/,
    )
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
    assert.match(
      page,
      /href="\/requests\?kind=account&amp;state=declined"[^>]*><span aria-hidden="true">‹/,
    )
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
    let { rowid } = connection.prepare('SELECT rowid FROM requests WHERE id = ?').get(id) as {
      rowid: number
    }
    assert.match(mailer.sent.at(-1)?.idempotencyKey ?? '', new RegExp(`^zadosti-done:${rowid}:`))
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
    assert.match(stranger.headers.get('Location') ?? '', /^\/sign-in\/google\?silent=1&/)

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
    let response = await browserOf(app).get(routes.admin.requests.show.href({ id: newRowId() }))
    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\/google\?silent=1&/)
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
    let folder = await mkdtemp(join(tmpdir(), 'zadosti-admin-email-'))
    try {
      await run(join(folder, 'zadosti.sqlite'))
    } finally {
      await rm(folder, { force: true, recursive: true })
    }
  }

  it('changes nothing on a restart with the same address', async () => {
    await inDatabase(async (file) => {
      await (await createZadosti({ ...ENVIRONMENT, DATABASE_PATH: file })).close()
      await (await createZadosti({ ...ENVIRONMENT, DATABASE_PATH: file })).close()

      assert.deepEqual(stored(file), { listed: [[MARIE.email, null]], removed: [], sessions: [] })
    })
  })

  it('replaces the listed administrator with another address and signs them out', async () => {
    await inDatabase(async (file) => {
      let google = createFakeGoogle(MARIE)
      let first = await createZadosti(
        { ...ENVIRONMENT, DATABASE_PATH: file },
        { fakeGoogle: google },
      )
      let cookie: string
      try {
        let browser = browserOf(first)
        await browser.signIn()
        assert.equal((await browser.get(routes.admin.settings.index.href())).status, 200)
        cookie = browser.cookie('zadosti_session') ?? ''
      } finally {
        await first.close()
      }
      assert.deepEqual(stored(file).sessions, [MARIE.email])

      let second = await createZadosti(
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
          new Request(new URL(routes.admin.settings.index.href(), ORIGIN), {
            headers: { Cookie: `zadosti_session=${cookie}` },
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
      await (await createZadosti({ ...ENVIRONMENT, DATABASE_PATH: file })).close()
      await (await createZadosti({ ...ENVIRONMENT, ADMIN_EMAIL: '', DATABASE_PATH: file })).close()

      assert.deepEqual(stored(file), { listed: [], removed: [MARIE.email], sessions: [] })
    })
  })
})

describe('the way to Google itself', () => {
  it('refuses with oauth when no client is configured', async () => {
    let app = await createZadosti({ ...ENVIRONMENT, DATABASE_PATH: ':memory:' })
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
    let app = await createZadosti({
      ...ENVIRONMENT,
      DATABASE_PATH: ':memory:',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
    })
    try {
      let browser = browserOf(app)
      let start = await browser.get(
        `${routes.admin.google.start.href()}?${new URLSearchParams({ redirectTo: routes.admin.settings.index.href() })}`,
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
