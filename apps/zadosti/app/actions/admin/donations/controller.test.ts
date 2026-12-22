import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import type { FakeMailer } from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import {
  codes,
  donationAccounts,
  donationDetails,
  requestEvents,
  requestOutcomes,
  requests,
} from '../../../data/schema.generated.ts'
import {
  askForConfirmation,
  type DonationsApp,
  isInFiles,
  JANA,
  MARIE,
  startDonations,
  TOMAS,
} from '../../../fixtures/donations.ts'
import { routes } from '../../../routes.ts'

const QUEUE = `${routes.admin.requests.index.href()}?kind=donation`
const REASON = 'Platbu z uvedených účtů jsme v tom roce nenašli.'

/** The page as a person reads it: no ties of Czech typography, no breaks inside an address. */
async function textOf(response: Response): Promise<string> {
  return (await response.text())
    .replaceAll('\u00a0', ' ')
    .replaceAll(/<wbr ?\/?>|<\/?span[^>]*>/g, '')
}

/** How many rows the app holds of any request, table by table. */
async function requestRows({ database }: DonationsApp) {
  return {
    codes: await database.count(codes),
    donation_accounts: await database.count(donationAccounts),
    donation_details: await database.count(donationDetails),
    request_events: await database.count(requestEvents),
    request_outcomes: await database.count(requestOutcomes),
    requests: await database.count(requests),
  }
}

const NOTHING = {
  codes: 0,
  donation_accounts: 0,
  donation_details: 0,
  request_events: 0,
  request_outcomes: 0,
  requests: 0,
}

/** Settles once the mailer is asked for one more e-mail, whether it has answered or not. */
async function nextSend(mailer: FakeMailer): Promise<void> {
  let askedBefore = mailer.asked
  while (mailer.asked === askedBefore) await new Promise((resolve) => setTimeout(resolve, 5))
}

describe('the donations’ queue', () => {
  let zadosti: DonationsApp
  let id: string
  let tomas: TestBrowser
  let token: string

  beforeEach(async () => {
    zadosti = await startDonations()
    await askForConfirmation(zadosti)
    id = (await zadosti.database.findOne(requests, { where: { contact_email: JANA.email } }))!.id
    tomas = await zadosti.signedIn(TOMAS)
    token = await tomas.csrfToken(QUEUE)
  })

  afterEach(() => zadosti.stop())

  let { askEnd, askSent, end, markSent } = routes.admin.donations

  function post(browser: TestBrowser, path: string, fields: Record<string, string> = {}) {
    return browser.post(path, { _csrf: token, ...fields })
  }

  it('shows the group the donor’s request with everything the confirmation needs', async () => {
    let queue = await textOf(await tomas.get(routes.admin.requests.index.href()))
    assert.match(queue, /Potvrzení o daru/)
    assert.match(queue, /Jana Novotná/)

    let page = await textOf(await tomas.get(routes.admin.requests.show.href({ id })))
    for (let shown of [
      JANA.year,
      '1234567899/0800',
      'SK75 0900 0000 0012 3456 7899',
      '14. 5. 1990',
      'Květná 12',
      '370 01',
      JANA.email,
      JANA.message,
    ]) {
      assert.ok(page.includes(shown), shown)
    }
    /* The account's actions and states are not the donation's. */
    assert.doesNotMatch(page, /Označit jako založené|Zamítnout|Opravit jméno/)
  })

  it('answers the administrator outside the group as if there were no such request', async () => {
    let marie = await zadosti.signedIn(MARIE)
    let marieToken = await marie.csrfToken(routes.admin.requests.index.href())
    let before = await requestRows(zadosti)
    for (let path of [
      QUEUE,
      routes.admin.requests.show.href({ id }),
      askSent.href({ id }),
      askEnd.href({ id }),
    ]) {
      let response = await marie.get(path)
      assert.equal(response.status, 404, path)
      assert.doesNotMatch(await response.text(), /Novotn/, path)
    }
    for (let path of [markSent.href({ id }), end.href({ id })]) {
      let response = await marie.post(path, { _csrf: marieToken, reason: REASON })
      assert.equal(response.status, 404, path)
    }
    assert.deepEqual(await requestRows(zadosti), before)
    assert.equal(
      zadosti.mailer.sent.some((message) => message.subject.startsWith('Vaše žádost')),
      false,
    )
  })

  it('has none of the account’s actions', async () => {
    let { correctName, decline, markDone, resendMail } = routes.admin.requests
    for (let action of [correctName, decline, markDone, resendMail]) {
      let response = await post(tomas, action.href({ id }), {
        firstName: 'Jiná',
        lastName: 'Jménová',
        reason: REASON,
      })
      assert.equal(response.status, 404, action.href({ id }))
    }
    let request = await zadosti.database.find(requests, id)
    assert.equal(request?.first_name, 'Jana')
    assert.equal(request?.done_at, null)
    assert.equal(request?.declined_at, null)
  })

  it('deletes everything once the confirmation is marked as sent, from the file too', async () => {
    assert.equal(await isInFiles(zadosti, 'Novotn'), true)
    let sentBefore = zadosti.mailer.sent.length
    let dialog = await textOf(await tomas.get(askSent.href({ id })))
    assert.match(dialog, /role="dialog"|<dialog/)

    let response = await post(tomas, markSent.href({ id }))
    assert.equal(response.status, 303)
    let queue = await textOf(await tomas.get(response.headers.get('Location') ?? ''))
    assert.match(queue, /Žádost je smazaná\./)
    assert.match(queue, /Žádná žádost nečeká/)

    assert.deepEqual(await requestRows(zadosti), NOTHING)
    assert.equal(await isInFiles(zadosti, 'Novotn'), false)
    assert.equal(await isInFiles(zadosti, 'jana.novotna'), false)
    assert.equal(zadosti.mailer.sent.length, sentBefore)

    /* The notice's link, and a second press in another window. */
    let gone = await tomas.get(routes.admin.requests.show.href({ id }))
    assert.equal(gone.status, 404)
    assert.match(await textOf(gone), /Žádost tu není/)
    let late = await post(tomas, markSent.href({ id }))
    assert.equal(late.status, 303)
    assert.match(
      await textOf(await tomas.get(late.headers.get('Location') ?? '')),
      /Žádost už je vyřízená\./,
    )
  })

  it('ends a request with a reason the donor gets, and deletes it', async () => {
    let empty = await post(tomas, end.href({ id }), { reason: ' ' })
    assert.equal(empty.status, 422)

    let response = await post(tomas, end.href({ id }), { reason: `${REASON}\nNapište nám <b>.` })
    assert.equal(response.status, 303)
    let message = zadosti.mailer.sent.at(-1)!
    assert.equal(message.to, JANA.email)
    assert.equal(message.replyTo, 'dary@vednemesicnik.test')
    assert.equal(message.subject, `Vaše žádost o potvrzení o daru za rok ${JANA.year}`)
    assert.ok(message.htmlBody.includes(REASON))
    assert.ok(message.htmlBody.includes('Napište nám &lt;b&gt;.'))
    assert.doesNotMatch(message.htmlBody, /1234567899|Květná|1990/)
    assert.deepEqual(await requestRows(zadosti), NOTHING)
    assert.match(await textOf(await tomas.get(QUEUE)), /E-mail byl odeslán a žádost je smazaná\./)
  })

  it('keeps the request waiting when the e-mail fails, with the reason in the dialog', async () => {
    zadosti.mailer.fail(true)
    let failed = await post(tomas, end.href({ id }), { reason: REASON })
    let body = await textOf(failed)
    assert.equal(failed.status, 200)
    assert.ok(body.includes(REASON))
    assert.notEqual(await zadosti.database.find(requests, id), null)
    let events = await zadosti.database.findMany(requestEvents, { where: { request_id: id } })
    assert.deepEqual(
      events.map((event) => event.mail),
      ['ended'],
    )

    zadosti.mailer.fail(false)
    let again = await post(tomas, end.href({ id }), { reason: REASON })
    assert.equal(again.status, 303)
    assert.deepEqual(await requestRows(zadosti), NOTHING)
  })

  it('sends one e-mail when two people end the request at once', async () => {
    let colleague = await zadosti.signedIn(TOMAS)
    let _csrf = await colleague.csrfToken(QUEUE)
    let sentBefore = zadosti.mailer.sent.length
    let responses = await Promise.all([
      post(tomas, end.href({ id }), { reason: REASON }),
      colleague.post(end.href({ id }), { _csrf, reason: 'Pošlete nám prosím datum platby.' }),
    ])
    assert.deepEqual(
      responses.map((response) => response.status),
      [303, 303],
    )
    assert.equal(zadosti.mailer.sent.length, sentBefore + 1)
    assert.deepEqual(await requestRows(zadosti), NOTHING)
    /* Only the one whose reason went is told so. */
    let queues = await Promise.all(
      [tomas.get(QUEUE), colleague.get(QUEUE)].map(async (page) => textOf(await page)),
    )
    let isFirstMailed = zadosti.mailer.sent.at(-1)!.htmlBody.includes(REASON)
    assert.match(queues[isFirstMailed ? 0 : 1]!, /E-mail byl odeslán a žádost je smazaná\./)
    assert.match(queues[isFirstMailed ? 1 : 0]!, /Žádost už je vyřízená\./)
  })

  it('holds a colleague’s decision until the e-mail of the first is through', async () => {
    let colleague = await zadosti.signedIn(TOMAS)
    let _csrf = await colleague.csrfToken(QUEUE)
    zadosti.mailer.slow(true)
    let isAsked = nextSend(zadosti.mailer)
    let ending = post(tomas, end.href({ id }), { reason: REASON })
    await isAsked
    let marked = await colleague.post(markSent.href({ id }), { _csrf })
    assert.equal(marked.status, 303)
    assert.match(await textOf(await colleague.get(QUEUE)), /Žádost už je vyřízená\./)
    await ending
    assert.match(await textOf(await tomas.get(QUEUE)), /E-mail byl odeslán a žádost je smazaná\./)
  })

  it('lets the held decision through when the e-mail failed', async () => {
    let colleague = await zadosti.signedIn(TOMAS)
    let _csrf = await colleague.csrfToken(QUEUE)
    zadosti.mailer.slow(true)
    zadosti.mailer.fail(true)
    let isAsked = nextSend(zadosti.mailer)
    let ending = post(tomas, end.href({ id }), { reason: REASON })
    await isAsked
    let marked = await colleague.post(markSent.href({ id }), { _csrf })
    assert.equal(marked.status, 303)
    assert.match(await textOf(await colleague.get(QUEUE)), /Žádost je smazaná\./)
    assert.equal((await ending).status, 200)
    assert.deepEqual(await requestRows(zadosti), NOTHING)
  })

  it('leaves an account request alone, and does not say there is one', async () => {
    let account = newRowId()
    await zadosti.database.create(requests, {
      account_role: 'member',
      contact_email: 'petr.maly@external.test',
      created_at: '2026-12-15T09:14:00.000Z',
      first_name: 'Petr',
      id: account,
      kind: 'account',
      last_name: 'Malý',
      verified_at: '2026-12-15T09:14:00.000Z',
    })
    let sentBefore = zadosti.mailer.sent.length
    for (let path of [markSent.href({ id: account }), end.href({ id: account })]) {
      assert.equal((await post(tomas, path, { reason: REASON })).status, 303)
      assert.match(await textOf(await tomas.get(QUEUE)), /Žádost už je vyřízená\./)
    }
    assert.notEqual(await zadosti.database.find(requests, account), null)
    assert.equal(zadosti.mailer.sent.length, sentBefore)
  })

  it('leaves the donor’s other requests alone', async () => {
    let year = String(Number(JANA.year) - 1)
    await askForConfirmation(zadosti, { year })
    await post(tomas, markSent.href({ id }))
    let left = await zadosti.database.findMany(requests)
    assert.equal(left.length, 1)
    assert.match(await textOf(await tomas.get(QUEUE)), /Jana Novotná/)
    assert.equal((await requestRows(zadosti)).request_outcomes, 1)
  })
})

describe('the donations’ group in Settings', () => {
  it('opens the form with the first group and never takes the group away', async () => {
    let zadosti = await startDonations({ hasGroup: false })
    try {
      let marie = await zadosti.signedIn(MARIE)
      let settings = await textOf(await marie.get(routes.admin.settings.index.href()))
      assert.match(settings, /Formulář je zavřený, dokud skupinu nenastavíte\./)
      assert.match(settings, /zatím nikam/)
      let token = await marie.csrfToken(routes.admin.settings.index.href())
      let { askGroup, setGroup } = routes.admin.settings
      assert.match(
        await textOf(await marie.get(askGroup.href({ kind: 'donation' }))),
        /Uložit a otevřít formulář/,
      )
      let form = routes.form.donation.index.href()
      assert.equal((await zadosti.donorBrowser().get(form)).status, 404)

      let save = (group: string) =>
        marie.post(setGroup.href({ kind: 'donation' }), { _csrf: token, group })
      assert.equal((await save('dary-vyrizeni@vednemesicnik.test')).status, 303)
      assert.equal((await zadosti.donorBrowser().get(form)).status, 200)
      let opened = await textOf(await marie.get(routes.admin.settings.index.href()))
      assert.match(opened, /Skupina je uložená a formulář je otevřený\./)
      assert.match(opened, /Odpovědi dárců chodí na /)
      assert.doesNotMatch(
        await textOf(await marie.get(askGroup.href({ kind: 'donation' }))),
        /otevřít formulář/,
      )

      assert.match(await textOf(await save('')), /Zadejte adresu skupiny\./)
      assert.equal((await zadosti.donorBrowser().get(form)).status, 200)
    } finally {
      await zadosti.stop()
    }
  })
})
