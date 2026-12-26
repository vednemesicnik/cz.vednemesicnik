import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it, type TestContext } from 'remix/test'

import { createMembershipStore } from '../../data/memberships.server.ts'
import {
  appAccount,
  membershipAdmissions,
  membershipDetails,
  membershipScans,
  requestEvents,
  requests,
} from '../../data/schema.generated.ts'
import { wordsOf } from '../../fixtures/enrolments.ts'
import {
  ADAM,
  ADAM_DATA,
  requestFrom,
  startMemberships,
  upload,
  VERA,
  withDraft,
} from '../../fixtures/memberships.ts'
import { isInFiles, MARIE, type QueueApp } from '../../fixtures/queue-app.ts'
import type { FakeRegisterMode } from '../../google/fake-register.server.ts'
import { REGISTER_COLUMNS } from '../../google/register-row.ts'
import { routes } from '../../routes.ts'

const { memberships, requests: pages, settings } = routes.admin
const QUEUE = `${pages.index.href()}?kind=membership`

type Browser = Awaited<ReturnType<QueueApp['signedIn']>>

let zadosti: QueueApp
let id: string
let today: Temporal.PlainDate

let pageHref = () => pages.show.href({ id })
let admission = () => zadosti.database.findOne(membershipAdmissions, { where: { request_id: id } })
let admittedMails = () =>
  zadosti.mailer.sent.filter(({ subject }) => subject.startsWith('Přijali jsme vás'))

async function connect() {
  let marie = await zadosti.signedIn(MARIE)
  let _csrf = await marie.csrfToken(settings.index.href())
  let toGoogle = await marie.post(settings.account.connect.href(), { _csrf })
  await marie.get(toGoogle.headers.get('Location') ?? '')
}

async function send(browser: Browser, href: string, fields: Record<string, string> = {}) {
  return browser.post(href, { _csrf: await browser.csrfToken(QUEUE), ...fields })
}

/** _Zapsat a poslat e-mail_ with a day, today's unless said otherwise. */
function record(browser: Browser, decidedOn = today.toString()) {
  return send(browser, memberships.admit.href({ id }), { decidedOn })
}

/** _Dokončit přijetí_. */
function finish(browser: Browser) {
  return send(browser, memberships.admit.href({ id }))
}

/** What the page an action led to says. */
async function wordsAfter(browser: Browser, answer: Response): Promise<string> {
  assert.equal(answer.status, 303)
  return wordsOf(await browser.get(answer.headers.get('Location') ?? ''))
}

/** Moves the sending back, so there are days to choose from. */
async function sentDaysAgo(days: number) {
  let sentAt = Temporal.Now.instant().subtract({ hours: 24 * days })
  await zadosti.database.update(requests, id, { verified_at: sentAt.toString() })
}

function quiet(testContext: TestContext) {
  testContext.mock.method(console, 'error', () => {})
}

describe('recording an admission (23e, 23g, 23h)', () => {
  beforeEach(async () => {
    zadosti = await startMemberships()
    await upload(await withDraft(zadosti))
    id = (await requestFrom(zadosti))!.id
    today = Temporal.Now.plainDateISO('Europe/Prague')
  })

  afterEach(() => zadosti.stop())

  it('files the declaration, writes the row, mails the applicant and leaves nothing here', async () => {
    await connect()
    let vera = await zadosti.signedIn(VERA)
    let details = await zadosti.database.findOne(membershipDetails, { where: { request_id: id } })
    let code = details?.application_code
    let dialog = await wordsOf(await vera.get(memberships.askAdmit.href({ id })))
    assert.match(dialog, /Zapsat přijetí do spolku Žadatel: Adam Řezek/)

    let queue = await wordsAfter(vera, await record(vera))

    assert.match(queue, /Přijetí je zapsané, e-mail byl odeslán a přihláška je smazaná\./)
    let [file, ...otherFiles] = zadosti.register.files
    assert.equal(otherFiles.length, 0)
    assert.equal(file?.name, `${code} Řezek.pdf`)
    assert.equal(file?.folderId, zadosti.register.folders.get(String(today.year)))
    let [row, ...otherRows] = zadosti.register.rows
    assert.equal(otherRows.length, 0)
    let cell = (name: (typeof REGISTER_COLUMNS)[number]) =>
      row?.values[REGISTER_COLUMNS.indexOf(name)]
    assert.equal(cell('Příjmení'), ADAM.lastName)
    assert.equal(cell('E-mail'), ADAM.email)
    let sinceEpoch = Temporal.PlainDate.from('1899-12-30').until(today, { largestUnit: 'days' })
    assert.equal(cell('Člen od'), sinceEpoch.days)
    assert.match(String(cell('Podepsané prohlášení')), new RegExp(file?.id ?? 'none'))
    assert.equal(admittedMails().length, 1)
    assert.equal(admittedMails()[0]?.to, ADAM.email)
    assert.equal(await requestFrom(zadosti), null)
    assert.equal(await zadosti.database.count(membershipScans), 0)
    assert.equal(await zadosti.database.count(membershipAdmissions), 0)
    assert.equal(await isInFiles(zadosti, ADAM.email), false)
  })

  it('takes a day from the sending to today, and says which one it needs', async () => {
    await connect()
    await sentDaysAgo(3)
    let vera = await zadosti.signedIn(VERA)
    let refused = [
      ['', /Zadejte datum rozhodnutí valného shromáždění\./],
      [
        today.subtract({ days: 4 }).toString(),
        /Zadejte datum od [\d. ]+, kdy byla přihláška odeslána/,
      ],
      [today.add({ days: 1 }).toString(), /Zadejte dnešní nebo dřívější datum\./],
    ] as const
    for (let [day, reason] of refused) {
      let answer = await record(vera, day)
      assert.equal(answer.status, 422, day)
      assert.match(await wordsOf(answer), reason)
    }
    assert.equal(zadosti.register.files.length, 0)
    assert.equal(await admission(), null)
    assert.equal((await record(vera, today.subtract({ days: 3 }).toString())).status, 303)
    assert.equal(zadosti.register.rows.length, 1)
  })

  it('writes under the last row somebody added by hand, whatever it lacks', async () => {
    await connect()
    let { register } = zadosti
    register.header.reverse()
    register.header.unshift('Poznámka')
    let byHand = (column: string, value: string) => ({
      mark: null,
      values: register.header.map((name) => (name === column ? value : '')),
    })
    let rows = [
      byHand('Příjmení', 'Malá'),
      byHand('Poznámka', 'doplnit'),
      { mark: null, values: [] },
      byHand('E-mail', 'jan.novak@external.test'),
    ]
    register.rows.push(...structuredClone(rows), { mark: null, values: [] })

    await record(await zadosti.signedIn(VERA))

    assert.equal(register.rows.length, 6)
    assert.deepEqual(register.rows.slice(0, 4), rows)
    assert.equal(register.rows[4]?.values[register.header.indexOf('Příjmení')], ADAM.lastName)
    assert.equal(register.rows[4]?.values[0], '')
  })

  for (let mode of ['refused', 'silent', 'column-missing', 'file-refused'] as const) {
    it(`leaves the application waiting when Google wrote nothing (${mode})`, async (testContext) => {
      quiet(testContext)
      await connect()
      let vera = await zadosti.signedIn(VERA)
      zadosti.register.setMode(mode)

      let answer = await record(vera)

      assert.equal(answer.status, 200)
      let html = await answer.text()
      assert.ok(html.includes(`value="${today}"`))
      let words = await wordsOf(new Response(html))
      assert.match(words, /Přijetí se nezapsalo Zkuste to znovu\. Google zápis nepřijal\./)
      let history =
        mode === 'silent' ? /Google zápis přijetí nepotvrdil/ : /Google zápis přijetí odmítl/
      assert.match(words, history)
      assert.equal(await admission(), null)
      assert.equal(admittedMails().length, 0)
      zadosti.register.setMode('answers')
      assert.equal((await record(vera)).status, 303)
      assert.equal(zadosti.register.files.length, 1)
      assert.equal(zadosti.register.rows.length, 1)
    })
  }

  let unfinished: [FakeRegisterMode, RegExp, RegExp][] = [
    ['file-lost-before', /Přijetí není potvrzené/, /zda se prohlášení uložilo/],
    ['file-lost-after', /Přijetí není potvrzené/, /zda se prohlášení uložilo/],
    ['row-lost-before', /Přijetí není potvrzené/, /zda se řádek zapsal/],
    ['row-lost-after', /Přijetí není potvrzené/, /zda se řádek zapsal/],
    ['row-refused', /Přijetí není dokončené/, /přijal prohlášení, ale řádek do tabulky ne/],
  ]
  for (let [mode, title, reason] of unfinished) {
    it(`is finished without a second file, row or e-mail (${mode})`, async (testContext) => {
      quiet(testContext)
      await connect()
      let vera = await zadosti.signedIn(VERA)
      zadosti.register.setMode(mode)
      let page = await wordsAfter(vera, await record(vera))
      assert.match(page, title)
      assert.match(page, reason)
      assert.doesNotMatch(page, /Uzavřít bez přijetí|Zapsat přijetí/)
      assert.match(await wordsOf(await vera.get(QUEUE)), title)
      assert.equal(admittedMails().length, 0)

      /* What was done before its answer was lost is found by the first finish; the rest is lost once
         more, and then goes through. */
      let isDone = mode === 'file-lost-after' || mode === 'row-lost-after'
      let first = await wordsAfter(vera, await finish(vera))
      assert.equal(/přihláška je smazaná/.test(first), isDone)
      zadosti.register.setMode('answers')
      if (!isDone) {
        assert.match(await wordsAfter(vera, await finish(vera)), /přihláška je smazaná/)
      }

      assert.equal(zadosti.register.files.length, 1)
      assert.equal(zadosti.register.rows.length, 1)
      assert.equal(admittedMails().length, 1)
      assert.equal(await requestFrom(zadosti), null)
    })
  }

  it('takes the attempt back once Google says that nothing was written', async (testContext) => {
    quiet(testContext)
    await connect()
    let vera = await zadosti.signedIn(VERA)
    zadosti.register.setMode('file-lost-before')
    await record(vera)
    zadosti.register.setMode('file-refused')

    let page = await wordsAfter(vera, await finish(vera))

    assert.match(page, /Zapište přijetí znovu\. Napoprvé se nic nezapsalo\./)
    assert.match(page, /Uzavřít bez přijetí/)
    assert.equal(await admission(), null)
  })

  it('files the declaration again when somebody binned it before the row', async (testContext) => {
    quiet(testContext)
    await connect()
    let vera = await zadosti.signedIn(VERA)
    zadosti.register.setMode('row-refused')
    await record(vera)
    let [binned] = zadosti.register.files
    binned!.isBinned = true

    /* The second upload is refused: the row's mark and the day stay. */
    zadosti.register.setMode('file-refused')
    await finish(vera)
    assert.equal((await admission())?.decided_on, today.toString())
    assert.equal((await admission())?.file_stored_at, null)
    zadosti.register.setMode('answers')

    assert.match(await wordsAfter(vera, await finish(vera)), /přihláška je smazaná/)
    let kept = zadosti.register.files.filter(({ isBinned }) => !isBinned)
    assert.equal(kept.length, 1)
    assert.match(JSON.stringify(zadosti.register.rows), new RegExp(kept[0]!.id))
  })

  it('links the declaration anew when somebody binned the one a row links', async (testContext) => {
    quiet(testContext)
    await connect()
    let vera = await zadosti.signedIn(VERA)
    zadosti.register.setMode('row-lost-after')
    await record(vera)
    zadosti.register.files[0]!.isBinned = true

    /* The new link's answer is lost, so nothing ends before the next finish has linked a file. */
    let page = await wordsAfter(vera, await finish(vera))
    assert.match(page, /Přijetí není potvrzené/)
    assert.match(page, /Řádek v tabulce členů není jasné, zda je zapsaný/)
    assert.equal(await zadosti.database.count(membershipScans), 1)
    assert.equal(admittedMails().length, 0)
    zadosti.register.setMode('answers')

    assert.match(await wordsAfter(vera, await finish(vera)), /přihláška je smazaná/)
    let [row, ...others] = zadosti.register.rows
    assert.equal(others.length, 0)
    let link = String(row?.values[REGISTER_COLUMNS.indexOf('Podepsané prohlášení')])
    let linked = zadosti.register.files.find((file) => link.includes(`/${file.id}/`))
    assert.equal(linked?.isBinned, false)
    assert.equal(zadosti.register.files.filter(({ isBinned }) => !isBinned).length, 1)
    assert.equal(row?.values[REGISTER_COLUMNS.indexOf('Příjmení')], ADAM.lastName)
  })

  it('keeps the first day, and neither closes nor ages out while it is unfinished', async (testContext) => {
    quiet(testContext)
    await connect()
    await sentDaysAgo(3)
    let vera = await zadosti.signedIn(VERA)
    let first = today.subtract({ days: 2 })
    zadosti.register.setMode('row-lost-before')
    await record(vera, first.toString())
    zadosti.register.setMode('answers')

    assert.match(await wordsAfter(vera, await record(vera)), /Platí datum rozhodnutí .* zadal dřív/)
    assert.equal((await admission())?.decided_on, first.toString())
    assert.equal(zadosti.register.rows.length, 0)
    let closed = await send(vera, memberships.close.href({ id }))
    assert.match(await wordsAfter(vera, closed), /Přihlášku teď nejde uzavřít/)
    for (let dialog of [memberships.askClose, memberships.askAdmit, memberships.askFinish]) {
      assert.equal((await vera.get(dialog.href({ id }))).headers.get('Location'), pageHref())
    }
    let early = await send(vera, memberships.finish.href({ id }))
    assert.equal(early.headers.get('Location'), pageHref())
    let store = createMembershipStore(zadosti.database)
    assert.equal(await store.sweepUnadmitted(today.add({ years: 2 })), 0)
    assert.notEqual(await requestFrom(zadosti), null)
  })

  it('records once when two people press at once', async () => {
    await connect()
    let [one, another] = [await zadosti.signedIn(VERA), await zadosti.signedIn(VERA)]
    let answers = await Promise.all([record(one), record(another)])
    assert.deepEqual(
      answers.map(({ status }) => status),
      [303, 303],
    )
    assert.equal(zadosti.register.rows.length, 1)
    assert.equal(admittedMails().length, 1)
    /* Whichever of them came second is told. */
    let told = [await wordsOf(await one.get(QUEUE)), await wordsOf(await another.get(QUEUE))]
    assert.equal(told.filter((words) => /Přihláška už je vyřízená\./.test(words)).length, 1)
    assert.equal(told.filter((words) => /Přijetí je zapsané/.test(words)).length, 1)
  })

  it('sends a failed e-mail again, even with the account disconnected', async () => {
    await connect()
    let vera = await zadosti.signedIn(VERA)
    zadosti.mailer.fail(true)
    let page = await wordsAfter(vera, await record(vera))
    assert.match(page, /Přijato ?od/)
    assert.match(page, /E-mail o přijetí do spolku se nepodařilo odeslat Přijetí je zapsané/)
    assert.match(page, /Přijetí zapsáno do tabulky členů/)
    assert.match(await wordsOf(await vera.get(QUEUE)), /E-mail o přijetí neodešel/)
    let resend = () => send(vera, pages.resendMail.href({ id }))
    assert.match(await wordsAfter(vera, await resend()), /Ani tentokrát se ho nepodařilo odeslat/)
    zadosti.mailer.fail(false)
    let another = await zadosti.signedIn(VERA)
    await zadosti.database.update(appAccount, 1, { disconnected_at: '2026-12-01T00:00:00Z' })

    let queue = await wordsAfter(vera, await resend())

    assert.match(queue, /E-mail o přijetí byl odeslán a přihláška je smazaná\./)
    assert.equal(admittedMails().length, 1)
    assert.equal(zadosti.register.rows.length, 1)
    assert.equal(await requestFrom(zadosti), null)
    let late = await send(another, pages.resendMail.href({ id }))
    assert.match(await wordsAfter(another, late), /Přihláška už je vyřízená\./)
  })

  it('finishes without the e-mail after a confirmation', async () => {
    await connect()
    let vera = await zadosti.signedIn(VERA)
    zadosti.mailer.fail(true)
    await record(vera)
    let dialog = await wordsOf(await vera.get(memberships.askFinish.href({ id })))
    assert.match(dialog, /Dokončit bez e-mailu\? Žadatel: Adam Řezek/)

    let done = await send(vera, memberships.finish.href({ id }))

    assert.match(await wordsAfter(vera, done), /Přihláška je smazaná\./)
    assert.equal(await requestFrom(zadosti), null)
    assert.equal(zadosti.register.rows.length, 1)
  })

  it('leads to the application in its place, however the admission ends (24c)', async () => {
    await connect()
    let vera = await zadosti.signedIn(VERA)
    let endings = {
      admit: () => memberships.admit.href({ id }),
      finish: () => memberships.finish.href({ id }),
      resend: () => pages.resendMail.href({ id }),
    }
    for (let [ending, hrefOf] of Object.entries(endings)) {
      let email = `${ending}@external.test`
      await upload(await withDraft(zadosti, { email }))
      let next = (await requestFrom(zadosti, email))!.id
      if (ending !== 'admit') {
        zadosti.mailer.fail(true)
        await record(vera)
        zadosti.mailer.fail(false)
      }
      let fields: Record<string, string> = ending === 'admit' ? { decidedOn: today.toString() } : {}

      let ended = await send(vera, `${hrefOf()}?state=waiting`, fields)

      assert.equal(ended.headers.get('Location'), `${QUEUE}&from=${next}`, ending)
      id = next
    }
  })

  it('says whom to ask while no account is connected', async (testContext) => {
    quiet(testContext)
    let vera = await zadosti.signedIn(VERA)
    let page = await wordsOf(await vera.get(pageHref()))
    assert.match(page, /Přijetí teď nejde zapsat Požádejte správce \(marie\.horakova@/)
    assert.equal((await vera.get(memberships.askAdmit.href({ id }))).status, 303)
    assert.equal((await record(vera)).headers.get('Location'), pageHref())

    await connect()
    zadosti.register.setMode('row-refused')
    await record(vera)
    zadosti.consent.revokeTokens()
    zadosti.register.setMode('answers')
    assert.equal((await finish(vera)).headers.get('Location'), pageHref())
    let cutShort = await wordsOf(await vera.get(pageHref()))
    assert.match(cutShort, /Po připojení účtu aplikace můžete přijetí dokončit\./)
    assert.match(cutShort, /Přijetí teď nejde dokončit/)
    assert.notEqual(await admission(), null)
  })

  it('is refused to everybody outside the group, the administrator included', async () => {
    await connect()
    let marie = await zadosti.signedIn(MARIE)
    let _csrf = await marie.csrfToken(settings.index.href())
    for (let route of [memberships.admit, memberships.finish, pages.resendMail]) {
      let answer = await marie.post(route.href({ id }), { _csrf, decidedOn: today.toString() })
      assert.equal(answer.status, 404)
    }
    assert.equal((await marie.get(memberships.askAdmit.href({ id }))).status, 404)
    assert.equal(zadosti.register.rows.length, 0)
  })

  it('logs and reports nothing of the applicant', async (testContext) => {
    let logged: string[] = []
    await zadosti.stop()
    zadosti = await startMemberships({
      reportError: (error) => logged.push(`reported ${String(error)}`),
    })
    await upload(await withDraft(zadosti))
    id = (await requestFrom(zadosti))!.id
    testContext.mock.method(console, 'error', (...parts: unknown[]) => {
      logged.push(parts.map(String).join(' '))
    })
    await connect()
    let vera = await zadosti.signedIn(VERA)
    for (let mode of ['refused', 'silent', 'column-missing', 'file-refused', 'row-refused']) {
      zadosti.register.setMode(mode as FakeRegisterMode)
      await record(vera)
    }
    assert.ok(logged.length >= 5)
    assert.ok(logged.some((line) => line.startsWith('reported')))
    assert.doesNotMatch(logged.join('\n'), ADAM_DATA)
    assert.ok((await zadosti.database.count(requestEvents)) >= 5)
  })
})
