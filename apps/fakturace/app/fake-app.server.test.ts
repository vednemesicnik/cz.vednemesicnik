import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { now } from './domain/dates.ts'
import { CONTROLS_PATH, createFakeApp, type FakeApp } from './fake-app.server.ts'
import { routes } from './routes.ts'

const ORIGIN = 'http://127.0.0.1:44610'

describe('the fake app', () => {
  let fakeApp: FakeApp

  beforeEach(async () => {
    fakeApp = await createFakeApp({
      APP_ORIGIN: ORIGIN,
      DATABASE_PATH: './db/never-opened.sqlite',
      NODE_ENV: 'test',
    })
  })

  afterEach(async () => {
    await fakeApp.close()
  })

  function fetchPath(path: string) {
    return fakeApp.fetch(new Request(new URL(path, ORIGIN)))
  }

  function pressControl(control: string, fields: Record<string, string> = {}) {
    return fakeApp.fetch(
      new Request(new URL(`${CONTROLS_PATH}/${control}`, ORIGIN), {
        body: new URLSearchParams(fields),
        method: 'POST',
      }),
    )
  }

  function choose(control: string, name: string, value: string) {
    return pressControl(control, { [name]: value })
  }

  function aBrowser() {
    return createTestBrowser({
      fetch: (request) => fakeApp.fetch(request),
      origin: ORIGIN,
      signIn: {
        // Who comes back is what the controls chose.
        google: { answerAs() {} },
        page: routes.auth.signIn.href(),
        start: routes.auth.google.start.href(),
      },
    })
  }

  it('answers its controls itself and passes the rest to the app', async () => {
    assert.match(await (await fetchPath(CONTROLS_PATH)).text(), /Fakturace on fakes/)
    assert.equal((await fetchPath(`${CONTROLS_PATH}/anything`)).status, 404)
    assert.equal((await fetchPath(routes.auth.signIn.href())).status, 200)
  })

  it('signs in whom its controls choose, as the group they choose answers', async () => {
    await choose('google', 'as', 'outsider')
    let outside = await aBrowser().signIn()
    assert.match(outside.headers.get('Location') ?? '', /error=notlisted/)

    await choose('google', 'as', 'colleague')
    await choose('membership', 'mode', 'unavailable')
    let unchecked = await aBrowser().signIn()
    assert.match(unchecked.headers.get('Location') ?? '', /error=unavailable/)

    await choose('membership', 'mode', 'answers')
    let inside = await aBrowser().signIn()
    assert.equal(inside.headers.get('Location'), routes.invoices.index.href())
    assert.equal((await choose('google', 'as', 'nobody-of-ours')).status, 400)
  })

  it('takes an invoice from a draft to its correction, and keeps what left', async () => {
    let browser = aBrowser()
    await browser.signIn()
    let token = await browser.csrfToken(routes.settings.account.href())
    let draft = (await fakeApp.repository.listInvoices(now().year)).find(
      ({ number }) => number === null,
    )
    assert.ok(draft, 'the made-up invoices no longer hold a draft')
    let { id } = draft

    async function press(path: string, fields: Record<string, string> = {}) {
      let answer = await browser.post(path, { _csrf: token, ...fields })
      assert.equal(answer.status, 303, path)
      return (await fakeApp.repository.getInvoice(id))!
    }

    let issued = await press(routes.invoices.issue.href({ id }))
    assert.equal(issued.status, 'issued')

    await press(routes.invoices.send.href({ id }), {
      body: 'Dobrý den',
      subject: 'Faktura',
      to: 'odberatel@external.test',
    })
    let sent = fakeApp.services.sent.at(-1)
    assert.equal(sent?.to, 'odberatel@external.test')
    let mail = fakeApp.services.sent.length - 1
    assert.match(await (await fetchPath(`${CONTROLS_PATH}/mail/${mail}`)).text(), /Dobrý den/)
    let filed = await fetchPath(`${CONTROLS_PATH}/documents/${issued.number}.html`)
    assert.ok((await filed.text()).includes(String(issued.number)))

    let paid = await press(routes.invoices.markPaid.href({ id }), {
      paidOn: issued.issueDate.toString(),
    })
    assert.equal(paid.payments.length, 1)

    await press(routes.invoices.createCreditNote.href({ id }), {
      amount: '100',
      customReason: 'Omyl v počtu',
      direction: 'decrease',
      issueDate: issued.issueDate.toString(),
      reason: 'Jiný důvod',
    })
    assert.ok([...fakeApp.services.documents.keys()].some((name) => name.startsWith('ODD')))
  })

  it('has a sent invoice come back, which a run of the job then marks', async () => {
    let browser = aBrowser()
    await browser.signIn()
    let token = await browser.csrfToken(routes.settings.account.href())
    let draft = (await fakeApp.repository.listInvoices(now().year)).find(
      ({ number }) => number === null,
    )
    assert.ok(draft, 'the made-up invoices no longer hold a draft')
    let { id } = draft
    await browser.post(routes.invoices.issue.href({ id }), { _csrf: token })
    await browser.post(routes.invoices.send.href({ id }), {
      _csrf: token,
      body: 'Dobrý den',
      subject: 'Faktura',
      to: 'preklep@external.test',
    })

    let mail = fakeApp.services.sent.length - 1
    assert.equal((await pressControl(`mail/${mail}/return`)).status, 303)
    assert.equal((await pressControl('jobs/run', { job: 'bounces' })).status, 303)

    let invoice = await fakeApp.repository.getInvoice(id)
    assert.equal(invoice?.undelivered?.reason, 'adresa neexistuje')
    assert.equal((await pressControl(`mail/${mail + 1}/return`)).status, 404)
    assert.equal((await pressControl('jobs/run', { job: 'nothing' })).status, 404)
  })
})
