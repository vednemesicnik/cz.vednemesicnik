import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  HONEYPOT_FIELD,
  STAMP_FIELD,
} from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { sql } from 'remix/data-table'
import { after, before, describe, it } from 'remix/test'

import {
  donationAccounts,
  donationDetails,
  limitEvents,
  requestEvents,
  requests,
} from '../../../data/schema.generated.ts'
import {
  askForConfirmation,
  DONATION_GROUP,
  donationForm,
  type DonationsApp,
  isInFiles,
  JANA,
  JANA_DATA,
  lastCodeTo,
  ORIGIN,
  startDonations,
} from '../../../fixtures/donations.ts'
import { sweepUnverified } from '../../../jobs/unverified-sweep.server.ts'
import { routes } from '../../../routes.ts'

const { donation } = routes.form

/** The page as a person reads it: no ties of Czech typography, no breaks inside an address. */
async function textOf(response: Response): Promise<string> {
  return (await response.text())
    .replaceAll('\u00a0', ' ')
    .replaceAll(/<wbr ?\/?>|<\/?span[^>]*>/g, '')
}

/** The accounts' fields of a drawn form, in order. */
function accountsOf(body: string): string[] {
  return [...body.matchAll(/<input[^>]*name="account"[^>]*>/g)].map(
    ([field]) => /value="([^"]*)"/.exec(field)?.[1] ?? '',
  )
}

function stampOf(body: string): string {
  return /name="drawnAt" type="hidden" value="([^"]+)"/.exec(body)?.[1] ?? ''
}

describe('the donor’s form', () => {
  let zadosti: DonationsApp

  before(async () => {
    zadosti = await startDonations()
  })

  after(() => zadosti.stop())

  it('draws the last three years, the donor types and one account, kept by nobody', async () => {
    let response = await zadosti.donorBrowser().get(donation.index.href())
    let body = await textOf(response)

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    for (let ago of [1, 2, 3]) assert.ok(body.includes(`value="${Number(JANA.year) + 1 - ago}"`))
    assert.match(body, /value="person"[\s\S]*value="sole_trader"[\s\S]*value="company"/)
    assert.deepEqual(accountsOf(body), [''])
    assert.match(body, /V zálohách údaje zůstanou ještě nejdéle 5 dní/)
    assert.match(body, /udaje@vednemesicnik\.test/)
  })

  it('takes the donor from the form to the page after the code, and tells the group', async () => {
    let page = await askForConfirmation(zadosti)
    assert.match(page, /Žádost je odeslaná/)
    assert.ok(page.includes(JANA.year))
    assert.match(page, /mailto:dary@vednemesicnik\.test/)

    let request = await zadosti.database.findOne(requests, {
      where: { contact_email: JANA.email },
    })
    assert.equal(request?.kind, 'donation')
    assert.notEqual(request?.verified_at, null)
    let accounts = await zadosti.database.findMany(donationAccounts, {
      where: { request_id: request!.id },
    })
    assert.deepEqual(
      accounts.map((row) => row.account),
      ['1234567899/0800', 'SK7509000000001234567899'],
    )

    let notices = zadosti.mailer.sent.filter((message) => message.to === DONATION_GROUP)
    assert.equal(notices.length, 1)
    let notice = notices[0]!
    assert.equal(notice.subject, `Žádost o potvrzení o daru za rok ${JANA.year}`)
    assert.equal(notice.replyTo, undefined)
    assert.ok(
      notice.htmlBody.includes(ORIGIN + routes.admin.requests.show.href({ id: request!.id })),
    )
    /* The footer's own address and numbers aside, nothing of the donor. */
    assert.doesNotMatch(JSON.stringify(notice), JANA_DATA)
    assert.equal(
      zadosti.mailer.sent.some((message) => message.to === 'marie.horakova@vednemesicnik.test'),
      false,
    )
  })

  it('starts no second request for the same donor and year, and one for another year', async () => {
    let email = 'dvakrat@external.test'
    await askForConfirmation(zadosti, { email })
    assert.match(await askForConfirmation(zadosti, { email }), /Žádost už čeká/)
    let otherYear = String(Number(JANA.year) - 1)
    assert.match(
      await askForConfirmation(zadosti, { email, year: otherYear }),
      /Žádost je odeslaná/,
    )
    assert.equal(await zadosti.database.count(requests, { where: { contact_email: email } }), 2)
  })

  it('names every field to mend and keeps what was typed', async () => {
    let sent = zadosti.mailer.sent.length
    let response = await zadosti.donorBrowser().post(
      donation.create.href(),
      donationForm({
        account: ['1234567898/0800', '19000107/0300', '19000107/0300'],
        birthDate: '31. 2. 1990',
        lastName: '',
        postalCode: '370',
      }),
    )
    let body = await textOf(response)

    assert.equal(response.status, 422)
    assert.match(body, /Napište příjmení\./)
    assert.match(body, /Takový den v kalendáři není\./)
    assert.match(body, /Napište pět číslic PSČ\./)
    assert.match(body, /Zkontrolujte číslo účtu\. Některá číslice nesedí\./)
    assert.match(body, /Stejné číslo je v poli „Číslo účtu 2“\./)
    assert.deepEqual(accountsOf(body), ['1234567898/0800', '19000107/0300', '19000107/0300'])
    assert.equal(zadosti.mailer.sent.length, sent)
  })

  it('adds and removes an account without script, counting and storing nothing', async () => {
    let browser = zadosti.donorBrowser()
    let drawn = await textOf(await browser.get(donation.index.href()))
    let counted = await zadosti.database.count(limitEvents)
    let stored = await zadosti.database.count(requests)

    let added = await browser.post(
      donation.create.href(),
      donationForm({ [STAMP_FIELD]: stampOf(drawn), account: ['12'], intent: 'add' }),
    )
    let addedBody = await textOf(added)
    assert.equal(added.status, 200)
    assert.deepEqual(accountsOf(addedBody), ['12', ''])
    assert.equal(stampOf(addedBody), stampOf(drawn))
    assert.doesNotMatch(addedBody, /Zkontrolujte číslo účtu/)

    let removed = await browser.post(
      donation.create.href(),
      donationForm({ account: ['1', '2', '3'], intent: 'remove-1' }),
    )
    assert.deepEqual(accountsOf(await removed.text()), ['1', '3'])

    let full = await browser.post(
      donation.create.href(),
      donationForm({ account: Array.from({ length: 10 }, String), intent: 'add' }),
    )
    let fullBody = await textOf(full)
    assert.equal(accountsOf(fullBody).length, 10)
    assert.match(fullBody, /nejvýš 10 účtů/)

    assert.equal(await zadosti.database.count(limitEvents), counted)
    assert.equal(await zadosti.database.count(requests), stored)
  })

  it('refuses a forged form, and answers a bot as a donor while doing nothing', async () => {
    let browser = zadosti.donorBrowser()
    let forged = await browser.post(donation.create.href(), donationForm({ year: '1999' }))
    assert.equal(forged.status, 400)

    let stored = await zadosti.database.count(requests)
    let sent = zadosti.mailer.sent.length
    let bot = await browser.post(
      donation.create.href(),
      donationForm({ [HONEYPOT_FIELD]: '123', email: 'robot@external.test' }),
    )
    assert.equal(bot.status, 303)
    assert.equal(await zadosti.database.count(requests), stored)
    assert.equal(zadosti.mailer.sent.length, sent)
  })

  it('fills the form in again from an unverified request, for a donor who mends it', async () => {
    let browser = zadosti.donorBrowser()
    await browser.post(donation.create.href(), donationForm({ email: 'oprava@external.test' }))
    let body = await textOf(await browser.get(donation.index.href()))
    assert.match(body, /value="14\. 5\. 1990"/)
    assert.match(body, /value="370 01"/)
    assert.deepEqual(accountsOf(body), ['1234567899/0800', 'SK75 0900 0000 0012 3456 7899'])
  })

  it('never opens the account’s request with the donation’s cookie, nor the other way', async () => {
    let browser = zadosti.donorBrowser()
    await browser.post(donation.create.href(), donationForm({ email: 'cookie@external.test' }))
    let token = browser.cookie('zadosti_donation')
    assert.notEqual(token, undefined)
    browser.keepCookie(`zadosti_request=${token}; Path=/form/account`)
    let account = await browser.get(routes.form.account.code.href())
    assert.equal(account.headers.get('Location'), routes.form.account.index.href())
  })

  it('keeps the request when the notice fails, and writes it into the history', async () => {
    let browser = zadosti.donorBrowser()
    let email = 'bez.upozorneni@external.test'
    await browser.post(donation.create.href(), donationForm({ email }))
    zadosti.mailer.fail(true)
    try {
      let verified = await browser.post(donation.verify.href(), {
        code: lastCodeTo(zadosti.mailer, email),
      })
      assert.equal(verified.headers.get('Location'), donation.sent.href())
    } finally {
      zadosti.mailer.fail(false)
    }
    let request = await zadosti.database.findOne(requests, { where: { contact_email: email } })
    let events = await zadosti.database.findMany(requestEvents, {
      where: { request_id: request!.id },
    })
    assert.deepEqual(
      events.map(({ kind, mail }) => ({ kind, mail })),
      [{ kind: 'mail_failed', mail: 'notice' }],
    )
  })

  it('draws the year of a form open over New Year again, chosen', async () => {
    let year = String(Number(JANA.year) - 3)
    let answer = await zadosti
      .donorBrowser()
      .post(donation.create.href(), donationForm({ city: '', year }))
    assert.equal(answer.status, 422)
    assert.match(await textOf(answer), new RegExp(`<input(?=[^>]*value="${year}")(?=[^>]*checked)`))
  })

  it('deletes an unverified donation with all it holds once its day is over', async () => {
    let browser = zadosti.donorBrowser()
    await browser.post(donation.create.href(), donationForm({ email: 'nikdy@external.test' }))
    let where = { where: { contact_email: 'nikdy@external.test' } }
    let request = await zadosti.database.findOne(requests, where)
    await sweepUnverified(zadosti.database, Temporal.Now.instant().add({ hours: 25 }))
    assert.equal(await zadosti.database.count(requests, where), 0)
    assert.equal(
      await zadosti.database.count(donationDetails, { where: { request_id: request!.id } }),
      0,
    )
    let left = await zadosti.database.exec(
      sql`SELECT id FROM codes WHERE request_id = ${request!.id}`,
    )
    assert.deepEqual(left.rows, [])
    assert.equal(await isInFiles(zadosti, 'nikdy@external.test'), false)
  })

  it('leaves no address in the file once only its limit’s counter was left to sweep', async () => {
    let address = 'pozdeji@external.test'
    await zadosti.donorBrowser().post(donation.create.href(), donationForm({ email: address }))
    await zadosti.database.deleteMany(requests, { where: { contact_email: address } })
    await sweepUnverified(zadosti.database, Temporal.Now.instant().add({ hours: 25 }))
    assert.equal(await isInFiles(zadosti, address), false)
  })
})

describe('the donor’s form without a group', () => {
  it('answers 404 on every address and stores nothing', async () => {
    let zadosti = await startDonations({ hasGroup: false })
    try {
      let browser = zadosti.donorBrowser()
      for (let path of [donation.index.href(), donation.code.href(), donation.sent.href()]) {
        assert.equal((await browser.get(path)).status, 404, path)
      }
      for (let path of [donation.create.href(), donation.verify.href(), donation.resend.href()]) {
        assert.equal((await browser.post(path, donationForm())).status, 404, path)
      }
      assert.equal(await zadosti.database.count(requests), 0)
      assert.equal(zadosti.mailer.sent.length, 0)
    } finally {
      await zadosti.stop()
    }
  })
})
