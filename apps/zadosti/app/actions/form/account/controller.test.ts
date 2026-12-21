import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { and, type Database, notNull } from 'remix/data-table'
import { after, before, describe, it } from 'remix/test'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { EMAIL_LOGO_URL } from '@vednemesicnik/server-kit/mail/document.server.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import { readPageChange } from '@vednemesicnik/server-kit/fixtures/page-change.ts'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import {
  HONEYPOT_FIELD,
  STAMP_FIELD,
} from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { openDatabase } from '../../../data/database.server.ts'
import {
  codes,
  limitEvents,
  requestEvents,
  requestOutcomes,
  requests,
} from '../../../data/schema.generated.ts'
import { FORM_STAMP_PURPOSE } from '../../../domain/request-form.ts'
import { type Environment, sessionSecrets } from '../../../environment.server.ts'
import {
  createFakeMailer,
  type FakeMailer,
} from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { routes } from '../../../routes.ts'
import { createZadosti, type Zadosti } from '../../../zadosti.server.ts'

const ORIGIN = 'http://127.0.0.1:44210'

const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: 'marie.horakova@vednemesicnik.test',
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  NODE_ENV: 'test',
}

/* A form drawn an hour ago, so a send from a test is never refused as too fast. */
const DRAWN_AN_HOUR_AGO = signFormStamp(
  FORM_STAMP_PURPOSE,
  sessionSecrets(ENVIRONMENT),
  Temporal.Now.instant().subtract({ hours: 1 }),
)

const PETR = {
  [STAMP_FIELD]: DRAWN_AN_HOUR_AGO,
  email: 'petr.maly@external.test',
  firstName: 'Petr',
  role: 'member',
  lastName: 'Malý',
  message: 'Píšu za redakci Rozhledů.',
}

/** One of the app's instances on a database file the test can read and age. */
type Running = {
  app: Zadosti
  close: () => Promise<void>
  database: Database
  mailer: FakeMailer
}

/* Every browser comes from an address of its own, so the limit of forms per IP address counts
   only the test that is about it. */
let nextAddress = 1

/** A browser with a cookie jar, following no redirect. */
function browserOf({ app }: Running, address = `192.0.2.${nextAddress++}`) {
  let browser = createTestBrowser({
    fetch: (request) => app.fetch(request),
    headers: { 'X-Forwarded-For': address },
    origin: ORIGIN,
  })
  return { ...browser, hasCookie: () => browser.cookie('zadosti_request') !== undefined }
}

type Browser = ReturnType<typeof browserOf>

/**
 * A page as two applicants would compare it: their own address aside, and the ids drawn anew for
 * every page (the logo's gradient, a field's control, an island's hydration).
 */
function comparable(body: string, email: string): string {
  return body
    .replaceAll(email, '…')
    .replace(/logo-gradient-[\w-]+/g, 'logo-gradient')
    .replace(/\bfield-s\w+-\d+\b/g, 'field')
    .replace(/\bh[0-9a-f]{8}\b/g, 'h')
}

/** The code of the last e-mail to `to`. */
function lastCodeTo(mailer: FakeMailer, to: string): string {
  let message = mailer.sent.findLast((each) => each.to === to)
  return /^Kód ([A-Z0-9]{8})$/.exec(message?.subject ?? '')?.[1] ?? ''
}

/** The one-time key a drawn form carries. */
function formKeyOf(body: string): string {
  return /name="formKey" type="hidden" value="([\w-]{43})"/.exec(body)?.[1] ?? ''
}

/** The signed instant a drawn form carries. */
function drawnAtOf(body: string): string {
  return /name="drawnAt" type="hidden" value="(\d+\.[\w-]{43})"/.exec(body)?.[1] ?? ''
}

/* The way back the sent page gives a person Schůzky sent (`10c`, `10d`), whatever the line breaks. */
const RETURN_HINT =
  /Pokud\suž\sschůzku\snemáte\sotevřenou,\svraťte\sse\sk\sní\spřes\snejnovější\sosobní\sodkaz\sz\se-mailu\sod\sSchůzek\./

/** Sends the form and follows to the code step. */
async function ask(browser: Browser, fields: Record<string, string> = {}): Promise<Response> {
  let response = await browser.post('/form/account', { ...PETR, ...fields })
  assert.equal(response.status, 303, await response.clone().text())
  assert.equal(response.headers.get('Location'), '/form/account/code')
  return browser.get('/form/account/code')
}

/** The requests `email` has made, whatever their state. */
function requestsFrom(email: string): Promise<number> {
  return zadosti.database.count(requests, { where: { contact_email: email } })
}

const directories: string[] = []

async function start(
  environment: Partial<Environment> = {},
  onSend?: (message: MailMessage) => Promise<void> | void,
): Promise<Running> {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-request-'))
  directories.push(directory)
  let path = join(directory, 'zadosti.sqlite')
  let mailer = createFakeMailer()
  let app = await createZadosti(
    { ...ENVIRONMENT, ...environment, DATABASE_PATH: path },
    {
      mailer: async (message) => {
        await onSend?.(message)
        return mailer.send(message)
      },
    },
  )
  let { close, database } = openDatabase(path)
  return { app, close, database, mailer }
}

async function stop(running: Running) {
  await running.close()
  await running.app.close()
}

let zadosti: Running
/** The codes in the database when each e-mail went, by its idempotency key. */
let codesAtSend = new Map<string, number>()

describe('the applicant’s request', () => {
  before(async () => {
    zadosti = await start({}, async (message) => {
      let id = message.idempotencyKey?.split(':')[1] ?? ''
      codesAtSend.set(
        message.idempotencyKey ?? '',
        await zadosti.database.count(codes, { where: { id } }),
      )
    })
  })

  after(async () => {
    await stop(zadosti)
    await Promise.all(directories.map((path) => rm(path, { force: true, recursive: true })))
  })

  it('draws the form without a sign-in, kept by nobody', async () => {
    let response = await browserOf(zadosti).get('/form/account')
    let body = await response.text()

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.match(body, /Účet na doméně spolku/)
    assert.match(body, /autocomplete="given-name"/)
    assert.match(body, /maxlength="60"/i)
    assert.match(body, /Pokračovat/)
    assert.doesNotMatch(body, /<span aria-hidden="true">‹<\/span>/)
    assert.notEqual(drawnAtOf(body), '')
    assert.match(body, /<div hidden><label>Fax<input autocomplete="off" name="fax" tabindex="-1"/i)
  })

  it('carries an app the code names and links back to none', async () => {
    let known = await (await browserOf(zadosti).get('/form/account?from=schuzky')).text()
    assert.match(known, /name="from" type="hidden" value="schuzky"|type="hidden" name="from"/)
    // Schůzky's `/` is a sign-in a guest cannot pass, and the meeting is still open in its tab.
    assert.doesNotMatch(known, /<span aria-hidden="true">‹<\/span>/)
    assert.doesNotMatch(known, /Zpět do Schůzek|schuzky\.vednemesicnik/)

    let unknown = await (
      await browserOf(zadosti).get('/form/account?from=https://evil.external.test')
    ).text()
    assert.doesNotMatch(unknown, /name="from"/)
    assert.doesNotMatch(unknown, /evil/)
  })

  it('says on the code step that a page did not open, and leaves a send to its own message', async () => {
    let step = await ask(browserOf(zadosti), { email: 'prechod@external.test' })
    let { failure, isWaitDrawn } = readPageChange(await step.text())
    assert.equal(isWaitDrawn, true)
    assert.deepEqual(failure, {
      isSendSaidByPage: true,
      pageHref: routes.form.account.code.href(),
    })
  })

  it('names what a person can mend and keeps what they typed', async () => {
    let sent = zadosti.mailer.sent.length
    let response = await browserOf(zadosti).post('/form/account', {
      ...PETR,
      email: 'petr',
      firstName: '',
    })
    let body = await response.text()

    assert.equal(response.status, 422)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.match(body, /Napište\sjméno\./)
    assert.match(body, /Napište\splatnou\se-mailovou\sadresu\./)
    assert.match(body, /value="Malý"/)
    assert.equal(zadosti.mailer.sent.length, sent)
  })

  it('comes back with focus on the first field in error, in the page’s order', async () => {
    for (let [fields, focused] of [
      [{ email: 'petr', firstName: '', lastName: '' }, 'firstName'],
      [{ email: 'petr', firstName: '' }, 'firstName'],
      [{ email: 'petr', lastName: '' }, 'lastName'],
      [{ email: 'petr' }, 'email'],
    ] as const) {
      let body = await (
        await browserOf(zadosti).post('/form/account', { ...PETR, ...fields })
      ).text()

      assert.equal(body.match(/<input[^>]*\sautofocus[\s=>]/g)?.length, 1)
      assert.match(body, new RegExp(`<input[^>]*\\sautofocus[^>]*name="${focused}"`))
    }
  })

  it('sends no code to an address on the association’s domain', async () => {
    let response = await browserOf(zadosti).post('/form/account', {
      ...PETR,
      email: 'petr@vednemesicnik.test',
    })

    assert.equal(response.status, 422)
    assert.match(
      await response.text(),
      /Napište\skontaktní\se-mail\smimo\sdoménu\s@vednemesicnik\.test\./,
    )
  })

  it('refuses a field over its limit before anything is stored', async () => {
    let requestsBefore = await zadosti.database.count(requests)
    let eventsBefore = await zadosti.database.count(limitEvents)

    for (let fields of [
      { firstName: 'a'.repeat(61) },
      { message: 'a'.repeat(1001) },
      { role: 'owner' },
    ]) {
      let response = await browserOf(zadosti).post('/form/account', { ...PETR, ...fields })
      assert.equal(response.status, 400)
    }
    assert.equal(await zadosti.database.count(requests), requestsBefore)
    assert.equal(await zadosti.database.count(limitEvents), eventsBefore)
  })

  describe('answers what the honeypot catches as a sent form, and does nothing', () => {
    /** Sends `fields` as the form and checks the answer is a sent form's, with nothing done. */
    async function caught(browser: Browser, fields: Record<string, string>) {
      let email = 'robot@external.test'
      let requestsBefore = await zadosti.database.count(requests)
      let eventsBefore = await zadosti.database.count(limitEvents)
      let mails = zadosti.mailer.sent.length

      let response = await browser.post('/form/account', { ...PETR, email, ...fields })
      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), '/form/account/code')
      assert.equal(response.headers.get('Cache-Control'), 'no-store')
      assert.ok(browser.hasCookie())

      assert.equal(await zadosti.database.count(requests), requestsBefore)
      assert.equal(await zadosti.database.count(limitEvents), eventsBefore)
      assert.equal(zadosti.mailer.sent.length, mails)
      let code = await browser.get('/form/account/code')
      assert.equal(code.status, 303)
      assert.equal(code.headers.get('Location'), '/form/account')
    }

    it('with the hidden field filled', async () => {
      await caught(browserOf(zadosti), { [HONEYPOT_FIELD]: '+420 777 000 000' })
    })

    it('sent sooner than a person could fill it', async () => {
      let browser = browserOf(zadosti)
      let drawnAt = drawnAtOf(await (await browser.get('/form/account')).text())
      await caught(browser, { [STAMP_FIELD]: drawnAt })
    })

    it('with no stamp, or a forged one', async () => {
      let [, signature] = DRAWN_AN_HOUR_AGO.split('.')
      for (let stamp of ['', '1', `0.${signature}`]) {
        await caught(browserOf(zadosti), { [STAMP_FIELD]: stamp })
      }
    })
  })

  it('takes the request through the code to “sent”', async () => {
    let browser = browserOf(zadosti)
    let email = 'jana.novakova@external.test'
    await browser.get('/form/account?from=schuzky')
    let response = await browser.post('/form/account', {
      ...PETR,
      email: 'Jana.Novakova@External.test',
      firstName: 'Jana',
      from: 'schuzky',
      lastName: 'Nováková Dvořáková',
    })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')

    let message = zadosti.mailer.sent.at(-1)!
    let code = lastCodeTo(zadosti.mailer, email)
    assert.equal(message.to, email)
    assert.equal(message.subject, `Kód ${code}`)
    assert.deepEqual(Object.keys(message).sort(), [
      'htmlBody',
      'idempotencyKey',
      'name',
      'subject',
      'to',
    ])
    // No name and no link; the one address in it is the logo's.
    assert.doesNotMatch(message.htmlBody, /Jana|Nováková|<a /)
    assert.deepEqual(message.htmlBody.match(/https?:[^"]+/g), [EMAIL_LOGO_URL])
    assert.match(message.idempotencyKey ?? '', /^zadosti-code:[0-9a-z]{24}$/)
    // The code was committed before its e-mail went.
    assert.equal(codesAtSend.get(message.idempotencyKey ?? ''), 1)
    // Only its hash is kept.
    assert.equal(await zadosti.database.count(codes, { where: { code_hash: code } }), 0)

    let codeStep = await browser.get('/form/account/code')
    let body = await codeStep.text()
    assert.equal(codeStep.status, 200)
    assert.equal(codeStep.headers.get('Cache-Control'), 'no-store')
    assert.match(body, /jana\.novakova@external\.test/)
    assert.match(body, /autocomplete="one-time-code"/)

    let wrong = await browser.post('/form/account/code', { code: 'AAAAAAAA' })
    assert.equal(wrong.status, 422)
    assert.match(await wrong.text(), /Zkontrolujte\skód\.\sZbývají\s4\spokusy\./)

    let right = await browser.post('/form/account/code', {
      code: `${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`,
    })
    assert.equal(right.status, 303)
    assert.equal(right.headers.get('Location'), '/form/account/sent')

    let sent = await browser.get('/form/account/sent')
    let sentBody = await sent.text()
    assert.equal(sent.headers.get('Cache-Control'), 'no-store')
    assert.match(sentBody, /Žádost\sje\sodeslaná/)
    assert.match(
      sentBody,
      /Zpráva\so\svyřízení\sžádosti\sse\sodešle\sna\sjana\.novakova@external\.test\./,
    )
    assert.match(sentBody, RETURN_HINT)
    assert.doesNotMatch(sentBody, /Zpět do Schůzek|schuzky\.vednemesicnik/)

    let row = await zadosti.database.findOne(requests, { where: { contact_email: email } })
    assert.ok(row !== null)
    assert.equal(row.proposed_address, 'jana.novakova-dvorakova@vednemesicnik.test')
    assert.equal(row.form_token_hash, null)
    assert.equal(row.source, 'schuzky')
    assert.notEqual(row.verified_at, null)

    // The token went with the outcome: the code step leads to it, as after a page that never came.
    assert.equal(
      (await browser.get('/form/account/code')).headers.get('Location'),
      '/form/account/sent',
    )
    assert.equal(
      (await browser.post('/form/account/code', { code })).headers.get('Location'),
      '/form/account/sent',
    )
  })

  it('answers the same until the code whether a request from the address waits or not', async () => {
    let waiting = 'eva.svobodova@external.test'
    let first = browserOf(zadosti)
    await ask(first, { email: waiting })
    await first.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, waiting) })

    let fresh = 'ondrej.kral@external.test'
    let again = browserOf(zadosti)
    let other = browserOf(zadosti)
    let againPage = await ask(again, { email: waiting })
    let otherPage = await ask(other, { email: fresh })

    assert.equal(againPage.status, otherPage.status)
    assert.equal(
      comparable(await againPage.text(), waiting),
      comparable(await otherPage.text(), fresh),
    )

    let stored = await zadosti.database.findOne(requests, {
      where: and({ contact_email: waiting }, notNull(requests.verified_at)),
    })
    let date = Temporal.Instant.from(stored!.verified_at!).toZonedDateTimeISO('Europe/Prague')

    await again.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, waiting) })
    let body = await (await again.get('/form/account/sent')).text()
    assert.match(body, /Žádost\suž\sčeká/)
    assert.match(
      body,
      new RegExp(`čeká\\sna\\svyřízení\\sod\\s${date.day}\\.\\s${date.month}\\.\\s${date.year}`),
    )
    assert.doesNotMatch(body, RETURN_HINT)
    assert.equal(await requestsFrom(waiting), 1)
  })

  it('says how to get back to the meeting when a request from Schůzky already waits', async () => {
    let waiting = 'marta.cerna@external.test'
    let first = browserOf(zadosti)
    await ask(first, { email: waiting })
    await first.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, waiting) })

    let again = browserOf(zadosti)
    await ask(again, { email: waiting, from: 'schuzky' })
    await again.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, waiting) })
    let body = await (await again.get('/form/account/sent')).text()
    assert.match(body, /Žádost\suž\sčeká/)
    assert.match(body, RETURN_HINT)
    assert.doesNotMatch(body, /schuzky\.vednemesicnik/)
  })

  it('fills the form in again for “Opravit údaje”', async () => {
    let browser = browserOf(zadosti)
    await ask(browser, { email: 'karel.dvorak@external.test', firstName: 'Karel' })

    let body = await (await browser.get('/form/account')).text()
    assert.match(body, /value="Karel"/)
    assert.match(body, /value="karel\.dvorak@external\.test"/)
    assert.match(body, /Píšu za redakci Rozhledů\./)

    // Sent again, it replaces the unverified request rather than adding one.
    await ask(browser, { email: 'karel.dvorak@external.test', firstName: 'Karel' })
    assert.equal(await requestsFrom('karel.dvorak@external.test'), 1)
    // The new code is mailed under a key of its own, whatever id SQLite gives it.
    assert.equal(
      zadosti.mailer.sent.filter((each) => each.to === 'karel.dvorak@external.test').length,
      2,
    )
  })

  it('spends a code after the fifth wrong one', async () => {
    let browser = browserOf(zadosti)
    let email = 'lucie.cerna@external.test'
    await ask(browser, { email })
    let code = lastCodeTo(zadosti.mailer, email)

    // A code longer than any code is refused and takes no attempt.
    assert.equal((await browser.post('/form/account/code', { code: 'AAAA-AAAA-AA' })).status, 400)
    for (let remaining of [4, 3, 2, 1]) {
      let body = await (await browser.post('/form/account/code', { code: 'AAAAAAAA' })).text()
      assert.match(
        body,
        remaining === 1 ? /Zbývá\s1\spokus\./ : new RegExp(`Zbývají\\s${remaining}\\spokusy`),
      )
    }
    let fifth = await (await browser.post('/form/account/code', { code: 'AAAAAAAA' })).text()
    assert.match(fifth, /Tento\suž\sneplatí/)

    let late = await browser.post('/form/account/code', { code })
    assert.equal(late.status, 422)
    assert.match(await late.text(), /Tento\suž\sneplatí/)
  })

  it('spends a code after 15 minutes', async () => {
    let browser = browserOf(zadosti)
    let email = 'tomas.vesely@external.test'
    await ask(browser, { email })
    let request = await zadosti.database.findOne(requests, { where: { contact_email: email } })
    let { affectedRows } = await zadosti.database.updateMany(
      codes,
      { expires_at: '2026-01-01T00:00:00.000Z' },
      { where: { request_id: request!.id } },
    )
    assert.equal(affectedRows, 1)

    let body = await (await browser.get('/form/account/code')).text()
    assert.match(body, /Pošlete\ssi\snový\skód\.\sTento\suž\sneplatí\./)
    assert.doesNotMatch(body, /one-time-code/)
    assert.equal(
      (await browser.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) }))
        .status,
      422,
    )
  })

  it('sends a new code that alone counts, and says so once', async () => {
    let browser = browserOf(zadosti)
    let email = 'adela.mala@external.test'
    await ask(browser, { email })
    let old = lastCodeTo(zadosti.mailer, email)

    let resend = await browser.post('/form/account/code/resend', {})
    assert.equal(resend.status, 303)
    assert.equal(resend.headers.get('Location'), '/form/account/code')
    let fresh = lastCodeTo(zadosti.mailer, email)
    assert.notEqual(fresh, old)

    assert.match(await (await browser.get('/form/account/code')).text(), /Nový\skód\sbyl\sodeslán/)
    assert.doesNotMatch(
      await (await browser.get('/form/account/code')).text(),
      /Nový\skód\sbyl\sodeslán/,
    )

    assert.equal((await browser.post('/form/account/code', { code: old })).status, 422)
    assert.equal((await browser.post('/form/account/code', { code: fresh })).status, 303)
  })

  it('sends three codes to an address in an hour and says when the next can go', async () => {
    let email = 'filip.horak@external.test'
    let browser = browserOf(zadosti)
    await ask(browser, { email })
    await browser.post('/form/account/code/resend', {})
    await browser.post('/form/account/code/resend', {})

    let refused = await browser.post('/form/account/code/resend', {})
    assert.equal(refused.status, 429)
    assert.match(await refused.text(), /O\sdalší\skód\spožádejte\snejdřív\sv\s\d{1,2}:\d{2}\./)

    let form = await browserOf(zadosti).post('/form/account', { ...PETR, email })
    assert.equal(form.status, 429)
    assert.match(await form.text(), /nejdřív\sv\s\d{1,2}:\d{2}/)
    assert.equal(zadosti.mailer.sent.filter((message) => message.to === email).length, 3)
  })

  it('takes ten forms an hour from one IP address', async () => {
    let address = '198.51.100.7'
    for (let index = 0; index < 10; index += 1) {
      let response = await browserOf(zadosti, address).post('/form/account', {
        ...PETR,
        email: `ip${index}@external.test`,
      })
      assert.equal(response.status, 303, String(index))
    }
    let refused = await browserOf(zadosti, address).post('/form/account', {
      ...PETR,
      email: 'ip10@external.test',
    })
    assert.equal(refused.status, 429)
    assert.match(await refused.text(), /Zkuste\sto\sznovu\sza\shodinu\.\sZ\stohoto\spřipojení/)
  })

  it('sends nothing to an empty cookie, and the code step only to its own browser', async () => {
    let stranger = browserOf(zadosti)
    for (let response of [
      await stranger.get('/form/account/code'),
      await stranger.post('/form/account/code', { code: 'AAAAAAAA' }),
      await stranger.post('/form/account/code/resend', {}),
      await stranger.get('/form/account/sent'),
    ]) {
      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), '/form/account')
    }
  })

  it('refuses a form sent from another site', async () => {
    let browser = browserOf(zadosti)
    let requestsBefore = await zadosti.database.count(requests)

    let byOrigin = await browser.post('/form/account', PETR, 'https://evil.external.test')
    let byFetchSite = await browser.request('/form/account', {
      body: new URLSearchParams(PETR),
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      method: 'POST',
    })

    assert.equal(byOrigin.status, 403)
    assert.equal(byFetchSite.status, 403)
    assert.equal(await zadosti.database.count(requests), requestsBefore)
  })

  it('tells the administrator once a request waits, and never of a second one', async () => {
    let email = 'tereza.kralova@external.test'
    let notices = () =>
      zadosti.mailer.sent.filter((message) => message.subject.startsWith('Žádost'))
    let before = notices().length
    let first = browserOf(zadosti)
    await ask(first, {
      email,
      firstName: 'Tereza',
      lastName: 'Králová',
      message: 'Ahoj <b>\nredakce',
    })
    await first.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) })

    let request = await zadosti.database.findOne(requests, { where: { contact_email: email } })
    let id = request!.id
    let notice = notices().at(-1)!
    assert.equal(notices().length, before + 1)
    assert.equal(notice.to, ENVIRONMENT.ADMIN_EMAIL)
    assert.equal(notice.replyTo, email)
    assert.equal(notice.subject, 'Žádost o účet: Tereza Králová')
    assert.match(notice.idempotencyKey, new RegExp(`^zadosti-notice:${id}:\\d{4}-`))
    assert.match(
      notice.htmlBody,
      new RegExp(`href="${ORIGIN}${routes.admin.requests.show.href({ id })}"`),
    )
    assert.match(notice.htmlBody, /Ahoj &lt;b&gt;\nredakce/)

    let second = browserOf(zadosti)
    await ask(second, { email })
    await second.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) })
    assert.match(await (await second.get('/form/account/sent')).text(), /Žádost\suž\sčeká/)
    assert.equal(notices().length, before + 1)
  })

  it('leads a form sent again to the request its first send made, with no second code', async () => {
    let email = 'martina.vesela@external.test'
    let codesSent = () => zadosti.mailer.sent.filter((message) => message.to === email).length
    let browser = browserOf(zadosti)
    let formKey = formKeyOf(await (await browser.get('/form/account')).text())
    assert.equal(formKey.length, 43)

    let beforeSend = browser.snapshot()
    assert.equal((await browser.post('/form/account', { ...PETR, email, formKey })).status, 303)
    browser.restore(beforeSend)
    let eventsBefore = await zadosti.database.count(limitEvents)

    let again = await browser.post('/form/account', {
      ...PETR,
      email,
      firstName: 'Martina',
      formKey,
    })
    assert.equal(again.status, 303)
    assert.equal(again.headers.get('Location'), '/form/account/code')
    assert.equal(codesSent(), 1)
    assert.equal(await requestsFrom(email), 1)
    assert.equal(await zadosti.database.count(limitEvents), eventsBefore)
    assert.match(
      await (await browser.get('/form/account/code')).text(),
      /martina\.vesela@external\.test/,
    )

    assert.equal(
      (await browser.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) }))
        .status,
      303,
    )
    let afterVerified = await browserOf(zadosti).post('/form/account', { ...PETR, email, formKey })
    assert.equal(afterVerified.status, 303)
    assert.equal(codesSent(), 2)
    assert.equal(await requestsFrom(email), 2)
  })

  it('leads a form sent again while its code is on its way to the step that says where it went', async () => {
    let reached = Promise.withResolvers<void>()
    let released = Promise.withResolvers<void>()
    let running = await start({}, async () => {
      reached.resolve()
      await released.promise
    })
    try {
      let browser = browserOf(running)
      let formKey = formKeyOf(await (await browser.get('/form/account')).text())
      let first = browser.post('/form/account', { ...PETR, formKey })
      await reached.promise

      let again = await browser.post('/form/account', { ...PETR, formKey })
      assert.equal(again.headers.get('Location'), '/form/account/code')
      let page = await (await browser.get('/form/account/code')).text()
      assert.match(page, /Kód\sbyl\sodeslán\sna\spetr\.maly@external\.test/)
      assert.doesNotMatch(page, /nepodařilo\sodeslat/)

      released.resolve()
      assert.equal((await first).status, 303)
      assert.equal(running.mailer.sent.length, 1)
    } finally {
      released.resolve()
      await stop(running)
    }
  })

  it('takes a forged or missing form key as a first send', async () => {
    let email = 'roman.blaha@external.test'
    for (let formKey of ['', 'not-a-key', 'A'.repeat(43)]) {
      assert.equal(
        (await browserOf(zadosti).post('/form/account', { ...PETR, email, formKey })).status,
        303,
      )
    }
    assert.equal(await requestsFrom(email), 3)
  })

  it('leads the code step to the outcome when the answer to the right code was lost', async () => {
    let email = 'simona.hajkova@external.test'
    let notices = () =>
      zadosti.mailer.sent.filter(
        (message) => message.replyTo === email && message.subject.startsWith('Žádost'),
      )
    let browser = browserOf(zadosti)
    await ask(browser, { email })
    let beforeAnswer = browser.snapshot()
    assert.equal(
      (await browser.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) }))
        .status,
      303,
    )

    for (let send of [
      () => browser.get('/form/account/code'),
      () => browser.post('/form/account/code', { code: 'AAAAAAAA' }),
      () => browser.post('/form/account/code/resend', {}),
    ]) {
      browser.restore(beforeAnswer)
      let response = await send()
      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), '/form/account/sent')
      assert.match(await (await browser.get('/form/account/sent')).text(), /Žádost\sje\sodeslaná/)
    }
    assert.equal(notices().length, 1)

    let second = browserOf(zadosti)
    await ask(second, { email })
    let beforeWaiting = second.snapshot()
    await second.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) })
    second.restore(beforeWaiting)
    assert.equal(
      (await second.get('/form/account/code')).headers.get('Location'),
      '/form/account/sent',
    )
    assert.match(await (await second.get('/form/account/sent')).text(), /Žádost\suž\sčeká/)
    assert.equal(notices().length, 1)

    await zadosti.database.updateMany(
      requestOutcomes,
      { created_at: Temporal.Now.instant().subtract({ minutes: 61 }).toString() },
      { where: { contact_email: email } },
    )
    browser.restore(beforeAnswer)
    assert.equal((await browser.get('/form/account/code')).headers.get('Location'), '/form/account')
  })

  it('draws the wait and the message for an answer that never came', async () => {
    let browser = browserOf(zadosti)
    let form = await (await browser.get('/form/account')).text()
    assert.match(form, /Odesílá\sse\skód…/)
    assert.match(form, /Stiskněte\sznovu\sPokračovat\./)

    let code = await (await ask(browser, { email: 'vit.zeman@external.test' })).text()
    assert.match(code, /data-pending-scope/)
    assert.match(code, /data-pending-lock/)
    assert.match(code, /Odesílá\sse\sžádost…/)
    assert.match(code, /Zkuste\sžádost\sodeslat\sznovu\./)
    assert.match(code, /Počkejte\sna\se-mail\ss\snovým\skódem\./)
  })

  it('keeps the request and the confirmation when the notice fails, and writes it down', async () => {
    let email = 'pavel.cerny@external.test'
    let browser = browserOf(zadosti)
    await ask(browser, { email })
    zadosti.mailer.fail(true)
    try {
      let right = await browser.post('/form/account/code', {
        code: lastCodeTo(zadosti.mailer, email),
      })
      assert.equal(right.headers.get('Location'), '/form/account/sent')
    } finally {
      zadosti.mailer.fail(false)
    }

    assert.match(await (await browser.get('/form/account/sent')).text(), /Žádost\sje\sodeslaná/)
    let request = await zadosti.database.findOne(requests, { where: { contact_email: email } })
    let failed = { kind: 'mail_failed', mail: 'notice', person_id: null } as const
    assert.equal(
      await zadosti.database.count(requestEvents, {
        where: { ...failed, request_id: request!.id },
      }),
      1,
    )
  })

  it('keeps the request when the mail service fails and offers a new code', async () => {
    let browser = browserOf(zadosti)
    let email = 'marek.benes@external.test'
    zadosti.mailer.fail(true)
    try {
      let codeStep = await ask(browser, { email })
      assert.match(
        await codeStep.text(),
        /Pošlete\ssi\snový\skód\.\sKód\sna\smarek\.benes@external\.test\sse\snepodařilo\sodeslat\./,
      )
      assert.equal(
        await zadosti.database.count(requests, {
          where: { contact_email: email, verified_at: null },
        }),
        1,
      )
      // A wrong code typed meanwhile still says nothing went out.
      let wrong = await (await browser.post('/form/account/code', { code: 'AAAAAAAA' })).text()
      assert.match(wrong, /se\snepodařilo\sodeslat/)
      assert.doesNotMatch(wrong, /Kód\sbyl\sodeslán/)
    } finally {
      zadosti.mailer.fail(false)
    }

    await browser.post('/form/account/code/resend', {})
    let body = await (await browser.get('/form/account/code')).text()
    assert.doesNotMatch(body, /nepodařilo/)
    assert.equal(
      (await browser.post('/form/account/code', { code: lastCodeTo(zadosti.mailer, email) }))
        .status,
      303,
    )
  })
})

describe('the daily cap of the public page', () => {
  it('stops the codes for everybody once it is reached', async () => {
    let capped = await start({ PUBLIC_MAIL_PER_DAY: '2' })
    try {
      await ask(browserOf(capped), { email: 'a@external.test' })
      await ask(browserOf(capped), { email: 'b@external.test' })

      let refused = await browserOf(capped).post('/form/account', {
        ...PETR,
        email: 'c@external.test',
      })
      assert.equal(refused.status, 429)
      assert.match(await refused.text(), /O\skód\szkuste\spožádat\spozději\./)
      assert.equal(capped.mailer.sent.length, 2)
    } finally {
      await stop(capped)
    }
  })
})
