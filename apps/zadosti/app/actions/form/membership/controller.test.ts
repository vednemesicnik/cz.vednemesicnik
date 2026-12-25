import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, before, describe, it } from 'remix/test'

import { createScanFiles, type ScanFiles } from '../../../data/scan-files.server.ts'
import {
  codes,
  membershipDetails,
  membershipScans,
  requestEvents,
  requests,
} from '../../../data/schema.generated.ts'
import { SCAN_LIMIT } from '../../../domain/declaration-scan.ts'
import { stamp } from '../../../domain/time.ts'
import { fakePdf, fakePhoto } from '../../../fake-declarations.server.ts'
import {
  ADAM,
  ADAM_DATA,
  MEMBERSHIP_GROUP,
  membershipForm,
  prove,
  requestFrom,
  shownDetails,
  startMemberships,
  upload,
  VERA,
  withDraft,
} from '../../../fixtures/memberships.ts'
import { isInFiles, lastCodeTo, ORIGIN, type QueueApp } from '../../../fixtures/queue-app.ts'
import { sweepScans } from '../../../jobs/scan-sweep.server.ts'
import { sweepUnverified } from '../../../jobs/unverified-sweep.server.ts'
import { routes } from '../../../routes.ts'

const { membership } = routes.form
const GONE = `${membership.index.href()}?draft=gone`

/** What a page says, without its markup and scripts. */
async function wordsOf(response: Response | Promise<Response>): Promise<string> {
  return (await textOf(response))
    .replaceAll(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]+>/g, ' ')
    .replaceAll(/\s+/g, ' ')
}

describe('the application for membership', () => {
  let zadosti: QueueApp
  let stored: ScanFiles
  let isStoringFailing = false
  let written: string[] = []

  before(async () => {
    stored = createScanFiles(':memory:')
    zadosti = await startMemberships({
      scanFiles: {
        ...stored,
        async write(id, bytes) {
          if (isStoringFailing) throw new Error('the volume is full')
          written.push(id)
          await stored.write(id, bytes)
        },
      },
    })
  })

  after(() => zadosti.stop())

  it('draws the form, kept by nobody and out of search', async () => {
    let response = await zadosti.browser().get(membership.index.href())
    let page = await textOf(response)

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.match(page, /<meta content="noindex" name="robots"/)
    assert.match(page, /name="address"/)
    assert.match(page, /https:\/\/vednemesicnik\.cz\/organization\/membership\/statutes\.pdf/)
    assert.match(page, /udaje@vednemesicnik\.test/)
    assert.doesNotMatch(page, /maxlength/i)
  })

  it('names every field to mend and keeps what was typed', async () => {
    let response = await zadosti
      .browser()
      .post(membership.create.href(), membershipForm({ address: '', birthDate: '31. 2. 2001' }))
    let page = await textOf(response)

    assert.equal(response.status, 422)
    assert.match(page, /Takový den v kalendáři není/)
    assert.match(page, /Napište adresu trvalého bydliště/)
    assert.match(page, /value="31\. 2\. 2001"/)
    assert.equal(page.match(/ autofocus/g)?.length, 1)
  })

  it('takes an adult from the details to a sent application', async () => {
    let browser = zadosti.browser()
    let proven = await prove(zadosti, browser)
    assert.equal(proven.headers.get('Location'), membership.signature.href())
    let noticesBefore = zadosti.mailer.sent.filter(({ to }) => to === MEMBERSHIP_GROUP)
    assert.deepEqual(noticesBefore, [])
    assert.equal((await requestFrom(zadosti))?.verified_at, null)

    let page = await wordsOf(browser.get(membership.signature.href()))
    assert.match(page, /Adam Řezek/)
    assert.match(page, /14\. 5\. 2001/)
    assert.match(page, /Pole označené \* hvězdičkou je povinné\./)
    assert.doesNotMatch(page, /zákonný zástupce/)

    let sent = await upload(browser)
    assert.equal(sent.status, 303, await sent.clone().text())
    assert.equal(sent.headers.get('Location'), membership.sent.href())
    let request = await requestFrom(zadosti)
    assert.notEqual(request?.verified_at, null)
    let details = await zadosti.database.findOne(membershipDetails, {
      where: { request_id: request!.id },
    })
    let scan = await zadosti.database.findOne(membershipScans, {
      where: { request_id: request!.id },
    })
    assert.equal(scan?.type, 'application/pdf')
    assert.deepEqual(await stored.read(scan!.id), fakePdf())

    let last = await wordsOf(browser.get(membership.sent.href()))
    assert.match(last, /Přihláška je odeslaná/)
    assert.ok(last.includes(details!.application_code))

    let received = zadosti.mailer.sent.findLast(({ to }) => to === ADAM.email)
    assert.equal(received?.replyTo, 'clenstvi@vednemesicnik.test')
    assert.ok(received?.htmlBody.includes(details!.application_code))
    assert.doesNotMatch(received?.htmlBody ?? '', ADAM_DATA)
    let notices = zadosti.mailer.sent.filter(({ to }) => to === MEMBERSHIP_GROUP)
    assert.equal(notices.length, 1)
    assert.ok(
      notices[0]?.htmlBody.includes(ORIGIN + routes.admin.requests.show.href({ id: request!.id })),
    )
    assert.doesNotMatch(JSON.stringify(notices[0]), ADAM_DATA)

    // Nobody decides one yet.
    let vera = await zadosti.signedIn(VERA)
    for (let path of [
      routes.admin.requests.show.href({ id: request!.id }),
      `${routes.admin.requests.index.href()}?kind=membership`,
    ]) {
      assert.equal((await vera.get(path)).status, 404)
    }
  })

  it('sent twice makes one application with one code', async () => {
    let browser = await withDraft(zadosti, { email: 'dvakrat@external.test' })
    let details = await shownDetails(browser)
    let before = browser.snapshot()
    await upload(browser, fakePdf(), details)
    let first = await wordsOf(browser.get(membership.sent.href()))
    browser.restore(before)

    let again = await upload(browser, fakePdf(), details)

    assert.equal(again.headers.get('Location'), membership.sent.href())
    assert.equal(await wordsOf(browser.get(membership.sent.href())), first)
    let mailed = zadosti.mailer.sent.filter(
      ({ subject, to }) => to === 'dvakrat@external.test' && !subject.startsWith('Kód '),
    )
    assert.equal(mailed.length, 1)
  })

  it('asks a minor for a guardian’s signature, on the page and on the sheet', async () => {
    let born = Temporal.Now.plainDateISO('Europe/Prague').subtract({ years: 16 })
    let browser = await withDraft(zadosti, {
      birthDate: `${born.day}. ${born.month}. ${born.year}`,
      email: 'nela.ticha@external.test',
    })

    assert.match(await wordsOf(browser.get(membership.signature.href())), /i zákonný zástupce/)
    let sheet = await browser.get(membership.declaration.href())
    assert.match(sheet.headers.get('Cache-Control') ?? '', /no-store/)
    assert.match(sheet.headers.get('Content-Security-Policy') ?? '', /default-src 'none'/)
    assert.equal(sheet.headers.get('X-Frame-Options'), 'SAMEORIGIN')
    assert.match(await sheet.text(), /Zákonný zástupce/)
  })

  it('escapes what the applicant typed on the sheet', async () => {
    let browser = await withDraft(zadosti, {
      address: '<script>alert(1)</script>',
      email: 'skript@external.test',
    })
    let sheet = await (await browser.get(membership.declaration.href())).text()

    assert.doesNotMatch(sheet, /<script/)
    assert.match(sheet, /&lt;script&gt;/)
    assert.doesNotMatch(sheet, /Zákonný zástupce/)
  })

  it('refuses a file that is missing, of another type or too large, and keeps the draft', async () => {
    let browser = await withDraft(zadosti, { email: 'soubor@external.test' })
    let large = new Uint8Array(SCAN_LIMIT + 1)
    large.set(fakePdf())
    let huge = new Uint8Array(SCAN_LIMIT + 1024 * 1024)
    for (let [bytes, said] of [
      [null, /Nahrajte podepsané prohlášení\./],
      [new TextEncoder().encode('<html>'), /Formát vybraného souboru se nepodařilo rozpoznat/],
      [large, /8 MB/],
      [huge, /8 MB/],
    ] as const) {
      let response = await upload(browser, bytes)
      assert.equal(response.status, 422)
      assert.match(await textOf(response), said)
    }
    assert.equal((await upload(browser, fakePhoto())).status, 303)
    let request = await requestFrom(zadosti, 'soubor@external.test')
    let scan = await zadosti.database.findOne(membershipScans, {
      where: { request_id: request!.id },
    })
    assert.equal(scan?.type, 'image/png')
  })

  it('says a declaration it could not store and sends nothing', async () => {
    let email = 'plno@external.test'
    let browser = await withDraft(zadosti, { email })
    isStoringFailing = true
    try {
      let response = await upload(browser)
      assert.equal(response.status, 503)
      assert.match(await textOf(response), /Soubor se nepodařilo uložit/)
    } finally {
      isStoringFailing = false
    }
    assert.equal((await requestFrom(zadosti, email))?.verified_at, null)
    assert.equal((await upload(browser)).headers.get('Location'), membership.sent.href())
  })

  it('takes the file away when another application came first', async () => {
    let email = 'soubezne@external.test'
    let first = await withDraft(zadosti, { email })
    let second = await withDraft(zadosti, { email })
    await upload(first)

    await upload(second)

    assert.match(await wordsOf(second.get(membership.sent.href())), /Přihláška už čeká/)
    assert.equal(await stored.read(written.at(-1)!), null)
  })

  it('tells of one that waits only after the code', async () => {
    let email = 'ceka@external.test'
    await upload(await withDraft(zadosti, { email }))
    let browser = zadosti.browser()
    await browser.post(membership.create.href(), membershipForm({ email }))
    assert.doesNotMatch(await wordsOf(browser.get(membership.code.href())), /čeká/)

    let verified = await browser.post(membership.verify.href(), {
      code: lastCodeTo(zadosti.mailer, email),
    })

    assert.equal(verified.headers.get('Location'), membership.sent.href())
    let page = await wordsOf(browser.get(membership.sent.href()))
    assert.match(page, /Přihláška už čeká/)
    assert.match(page, /clenstvi@vednemesicnik\.test/)
  })

  it('takes no sheet from a page drawn before a correction', async () => {
    let email = 'dva.panely@external.test'
    let browser = await withDraft(zadosti, { email })
    let drawnBefore = await shownDetails(browser)
    await browser.post(membership.correct.href(), membershipForm({ address: 'Lipová 3', email }))
    await browser.get(membership.signature.href())

    // Without a file too: its page would be drawn anew, and the old sheet would pass the next time.
    for (let file of [null, fakePdf()]) {
      let sent = await upload(browser, file, drawnBefore)
      assert.equal(sent.headers.get('Location'), membership.signature.href())
    }
    assert.match(
      await wordsOf(browser.get(membership.signature.href())),
      /Vytiskněte a podepište nové prohlášení/,
    )
    assert.equal((await requestFrom(zadosti, email))?.verified_at, null)

    assert.equal((await upload(browser)).headers.get('Location'), membership.sent.href())
  })

  it('says what waits to the same code sent twice at once', async () => {
    let email = 'dvakrat.kod@external.test'
    await upload(await withDraft(zadosti, { email }))
    let browser = zadosti.browser()
    await browser.post(membership.create.href(), membershipForm({ email }))
    let code = lastCodeTo(zadosti.mailer, email)

    let answers = await Promise.all([
      browser.post(membership.verify.href(), { code }),
      browser.post(membership.verify.href(), { code }),
    ])

    for (let answer of answers) {
      assert.equal(answer.headers.get('Location'), membership.sent.href())
    }
  })

  it('keeps the browser’s place for 30 days though the answer to the code was lost', async () => {
    let email = 'ztracena@external.test'
    let browser = zadosti.browser()
    await browser.post(membership.create.href(), membershipForm({ email }))
    let before = browser.snapshot()
    await browser.post(membership.verify.href(), { code: lastCodeTo(zadosti.mailer, email) })
    browser.restore(before)

    let opened = await browser.get(membership.signature.href())

    assert.match(opened.headers.get('Set-Cookie') ?? '', /Max-Age=2592000/)
    let again = await browser.get(membership.signature.href())
    assert.equal(again.headers.get('Set-Cookie'), null)
  })

  it('corrects the details once, with the same address or a new code', async () => {
    let email = 'oprava@external.test'
    let browser = await withDraft(zadosti, { email })
    let corrected = await browser.post(
      membership.correct.href(),
      membershipForm({ address: 'Lipová 3, Praha', email }),
    )
    assert.equal(corrected.headers.get('Location'), membership.signature.href())
    let page = await wordsOf(browser.get(membership.signature.href()))
    assert.match(page, /Lipová 3, Praha/)
    assert.match(page, /Vytiskněte a podepište nové prohlášení/)
    assert.doesNotMatch(
      await wordsOf(browser.get(membership.signature.href())),
      /Vytiskněte a podepište nové prohlášení/,
    )

    let other = 'jina.oprava@external.test'
    let moved = await browser.post(membership.correct.href(), membershipForm({ email: other }))
    assert.equal(moved.headers.get('Location'), membership.code.href())
    assert.equal(await requestFrom(zadosti, email), null)
    assert.equal(
      (await browser.get(membership.signature.href())).headers.get('Location'),
      membership.code.href(),
    )
    await browser.post(membership.verify.href(), { code: lastCodeTo(zadosti.mailer, other) })
    assert.equal((await browser.get(membership.signature.href())).status, 200)
  })

  it('sends a proved draft past the form and the code', async () => {
    let browser = await withDraft(zadosti, { email: 'zpet@external.test' })
    for (let path of [membership.index.href(), membership.code.href()]) {
      let response = await browser.get(path)
      assert.equal(response.headers.get('Location'), membership.signature.href())
    }
  })

  it('is deleted by its applicant, whole', async () => {
    let email = 'smazana@external.test'
    let browser = await withDraft(zadosti, { address: 'Tajná ulice 77, Písek', email })
    let asked = await textOf(browser.get(membership.askDiscard.href()))
    assert.match(asked, /Smazat rozepsanou přihlášku\?/)
    assert.match(asked, /<div[^>]* inert/)

    let deleted = await browser.post(membership.discard.href(), {})

    assert.equal(deleted.headers.get('Location'), membership.discarded.href())
    assert.match(
      await wordsOf(browser.get(membership.discarded.href())),
      /Rozepsaná přihláška je smazaná/,
    )
    assert.equal(browser.cookie('zadosti_membership'), undefined)
    assert.equal(await requestFrom(zadosti, email), null)
    assert.equal(await isInFiles(zadosti, 'Tajná ulice 77'), false)
  })

  it('leads a browser with no draft to the form, which says why', async () => {
    let browser = zadosti.browser()
    for (let path of [
      membership.signature.href(),
      membership.declaration.href(),
      membership.edit.href(),
      membership.askDiscard.href(),
    ]) {
      assert.equal((await browser.get(path)).headers.get('Location'), GONE)
    }
    assert.equal((await upload(browser)).headers.get('Location'), GONE)
    assert.match(await wordsOf(browser.get(GONE)), /Zkuste původní prohlížeč/)
  })

  it('keeps a proved draft for 30 days, and its file no longer than its row', async () => {
    let email = 'tricet@external.test'
    await withDraft(zadosti, { email })
    let now = Temporal.Now.instant()
    let request = await requestFrom(zadosti, email)
    let details = await zadosti.database.findOne(membershipDetails, {
      where: { request_id: request!.id },
    })
    let provedAt = (at: Temporal.Instant) =>
      zadosti.database.update(membershipDetails, details!.id, { address_verified_at: stamp(at) })
    await zadosti.database.update(requests, request!.id, {
      created_at: stamp(now.subtract({ hours: 24 * 31 })),
    })

    await provedAt(now.subtract({ hours: 24 * 29 }))
    await sweepUnverified(zadosti.database, now)
    assert.notEqual(await requestFrom(zadosti, email), null)
    await provedAt(now.subtract({ hours: 24 * 30 + 1 }))
    await sweepUnverified(zadosti.database, now)
    assert.equal(await requestFrom(zadosti, email), null)
    assert.equal(await zadosti.database.count(codes, { where: { request_id: request!.id } }), 0)

    let sent = await requestFrom(zadosti)
    let scan = await zadosti.database.findOne(membershipScans, { where: { request_id: sent!.id } })
    let later = now.add({ hours: 3 })
    await sweepScans(zadosti.database, stored, later)
    assert.notEqual(await stored.read(scan!.id), null)
    await zadosti.database.delete(requests, sent!.id)
    await sweepScans(zadosti.database, stored, later)
    assert.equal(await stored.read(scan!.id), null)
  })

  it('keeps an application whose e-mails did not go, and says so in its history', async () => {
    let email = 'bezposty@external.test'
    let browser = await withDraft(zadosti, { email })
    zadosti.mailer.fail(true)
    try {
      assert.equal((await upload(browser)).status, 303)
    } finally {
      zadosti.mailer.fail(false)
    }
    let request = await requestFrom(zadosti, email)
    assert.notEqual(request?.verified_at, null)
    let events = await zadosti.database.findMany(requestEvents, {
      where: { request_id: request!.id },
    })
    assert.deepEqual(events.map(({ mail }) => mail).sort(), ['notice', 'received'])
  })
})

describe('the application for membership where it is not taken', () => {
  let paths = Object.values(membership).map((route) => ({
    method: route.method,
    path: route.href(),
  }))

  it('answers 404 on every address while the kind has no group', async () => {
    let zadosti = await startMemberships({ hasGroup: false })
    try {
      for (let { method, path } of paths) {
        let browser = zadosti.browser()
        let response = method === 'POST' ? await browser.post(path, {}) : await browser.get(path)
        assert.equal(response.status, 404, `${method} ${path}`)
      }
    } finally {
      await zadosti.stop()
    }
  })
})
