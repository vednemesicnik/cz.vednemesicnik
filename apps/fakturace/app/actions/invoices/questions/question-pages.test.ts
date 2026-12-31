import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, before, describe, it } from 'remix/test'

import { customer as customerDraft, draft, EDITOR, AUTHOR } from '../../../data/test-data.server.ts'
import { today } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import {
  dialogIn,
  issueInvoice,
  type QuestionsApp,
  startQuestionsApp,
  textIn,
  locationOf,
} from './questions-test.server.ts'

let app: QuestionsApp
let year = today().year

before(async () => {
  app = await startQuestionsApp()
})

after(async () => {
  await app.close()
})

/** An invoice each question is offered on, and the words of its dialog. */
const QUESTIONS: [act: string, subject: () => Promise<Invoice>, title: string, submit: string][] = [
  ['cancel', () => app.sent(), 'Stornovat fakturu', 'Stornovat'],
  [
    'discard',
    () => app.repository.createDraft(draft(), EDITOR),
    'Smazat koncept?',
    'Smazat koncept',
  ],
  ['mark-paid', () => app.sent(), 'Zapsat platbu faktury', 'Zapsat platbu'],
  ['refund', () => decreased(), 'Zapsat vrácení peněz', 'Zapsat vrácení'],
  ['return', () => app.sent(), 'Vrátit fakturu', 'Vrátit k opravě'],
  ['write-off', () => overdue(), 'Odepsat nezaplacenou částku u faktury', 'Odepsat'],
]

async function overdue(): Promise<Invoice> {
  let on = today().subtract({ days: 60 })
  return app.sent({ dueDate: on.add({ days: 14 }), issueDate: on })
}

async function decreased(): Promise<Invoice> {
  let invoice = await app.sent()
  return app.repository.issueCorrection(
    invoice.id,
    { actKey: null, change: -5000, dueDate: null, issueDate: today(), reason: 'Chybí položka' },
    EDITOR,
  )
}

function addressOf({ id }: Invoice, act: string): string {
  return `${routes.invoices.detail.href({ id })}/${act}`
}

describe('a question about an invoice', () => {
  for (let [act, subject, title, submit] of QUESTIONS) {
    it(`asks ${act} at its own address, over the invoice, and posts back to it`, async () => {
      let invoice = await subject()
      let address = addressOf(invoice, act)

      let response = await app.browser.get(address)
      let html = await response.text()
      let dialog = dialogIn(html)

      assert.equal(response.status, 200)
      assert.ok(textIn(dialog).includes(title), textIn(dialog).slice(0, 200))
      assert.ok(dialog.includes(`action="${address}"`), 'the answer goes to another address')
      assert.match(dialog, new RegExp(`<button[^>]*>(<[^>]+>)*${submit}<`))
      assert.match(dialog, new RegExp(`<a[^>]*href="${addressOf(invoice, '').slice(0, -1)}"`))
      assert.match(html.slice(0, html.indexOf('role="dialog"')), /inert/)
    })
  }

  it('has a key of its own every time it is drawn', async () => {
    let address = addressOf(await app.sent(), 'mark-paid')
    let keys = [await app.page(address), await app.page(address)].map(
      (html) => /name="actKey"[^>]*value="([^"]+)"/.exec(html)?.[1],
    )

    assert.ok(keys[0] !== undefined)
    assert.notEqual(keys[0], keys[1])
  })

  it('answers 404 about an invoice that does not exist', async () => {
    assert.equal(
      (await app.browser.get(addressOf({ id: 'neni' } as Invoice, 'cancel'))).status,
      404,
    )
  })

  it('leads back to the invoice when its state no longer offers the act', async () => {
    let waiting = await issueInvoice(app.repository)

    let response = await app.browser.get(addressOf(waiting, 'write-off'))

    assert.equal(response.status, 303)
    assert.equal(locationOf(response), routes.invoices.detail.href({ id: waiting.id }))
  })
})

describe('the page a question was asked on', () => {
  let list = `year=${year}&status=unpaid`

  it('stands under the dialog and takes the answer back, with its year and filter', async () => {
    let invoice = await app.sent()
    let address = `${addressOf(invoice, 'cancel')}?from=list&${list}`
    let html = await app.page(address)
    let dialog = dialogIn(html)
    let back = `${routes.invoices.index.href()}?${list}`

    assert.ok(html.includes('data-metrics'), 'the list is not under the dialog')
    assert.ok(dialog.includes(`href="${back.replaceAll('&', '&amp;')}"`), 'Zpět leads elsewhere')
    assert.ok(dialog.includes(`action="${address.replaceAll('&', '&amp;')}"`))

    let answered = await app.post(address, { reason: 'Vystaveno dvakrát' })
    assert.equal(answered.status, 303)
    assert.equal(locationOf(answered), back)
  })

  it('stays under a refused answer', async () => {
    let address = `${addressOf(await app.sent(), 'cancel')}?from=list&${list}`

    let refused = await app.post(address, { reason: ' ' })
    let html = await refused.text()

    assert.equal(refused.status, 422)
    assert.ok(html.includes('data-metrics'))
    assert.ok(textIn(dialogIn(html)).includes('Uveďte důvod storna.'))
  })

  it('is the customer it was asked on', async () => {
    let { id: customerId } = await app.repository.createCustomer(customerDraft(), AUTHOR)
    let invoice = await app.sent({ customerId })
    let address = `${addressOf(invoice, 'cancel')}?from=customer`
    let customerHref = routes.customers.detail.href({ id: customerId })

    assert.ok(dialogIn(await app.page(address)).includes(`href="${customerHref}"`))
    assert.equal(locationOf(await app.post(address, { reason: 'Vystaveno dvakrát' })), customerHref)
  })

  it('is never an address of somebody else', async () => {
    let invoice = await app.sent()
    for (let from of [
      'https://phishing.external.test/',
      '//phishing.external.test/',
      '/settings',
    ]) {
      let address = `${addressOf(invoice, 'cancel')}?${new URLSearchParams({ from })}`
      let dialog = dialogIn(await textOf(app.browser.get(address)))

      assert.ok(dialog.includes(`href="${routes.invoices.detail.href({ id: invoice.id })}"`), from)
      assert.doesNotMatch(dialog, /phishing|\/settings/, from)
    }
  })
})
