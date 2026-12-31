import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { after, before, describe, it } from 'remix/test'

import { AUTHOR } from '../../../data/test-data.server.ts'
import { today } from '../../../domain/dates.ts'
import { routes } from '../../../routes.ts'
import { dialogIn, type QuestionsApp, startQuestionsApp, textIn } from './questions-test.server.ts'

let app: QuestionsApp
let on = today().toString()

before(async () => {
  app = await startQuestionsApp()
})

after(async () => {
  await app.close()
})

function paymentsOf(id: string) {
  return app.repository.getInvoice(id).then((invoice) => invoice?.payments ?? [])
}

describe('recording a payment', () => {
  it('names what is owed and records the whole of it', async () => {
    let { id, number } = await app.sent()
    let address = routes.invoices.markPaid.href({ id })
    let question = textIn(dialogIn(await app.page(address)))

    assert.ok(question.includes(`Zapsat platbu faktury ${number}`))
    assert.ok(question.includes('Zbývá zaplatit 200,00 Kč'), question)

    let answered = await app.post(address, {
      amount: '12',
      amountChoice: 'whole',
      paidOn: on,
      paymentMethod: 'cash',
    })
    assert.equal(answered.status, 303)
    let [payment, ...others] = await paymentsOf(id)
    assert.deepEqual(others, [])
    assert.equal(payment?.amount, 20000, 'an amount nobody chose was read')
    assert.equal(payment?.method, 'cash')
  })

  it('records another amount, and asks for the next one with what is left', async () => {
    let { id, number } = await app.sent()
    let address = routes.invoices.markPaid.href({ id })

    await app.post(address, { amount: '50', amountChoice: 'other', paidOn: on })

    assert.equal((await paymentsOf(id))[0]?.amount, 5000)
    let question = textIn(dialogIn(await app.page(address)))
    assert.ok(question.includes(`Zapsat platbu faktury ${number}`))
    assert.ok(question.includes('Zbývá zaplatit 150,00 Kč'))
  })

  it('refuses an amount that is none and keeps what was filled in', async () => {
    let { id } = await app.sent()

    let refused = await app.post(routes.invoices.markPaid.href({ id }), {
      amount: 'nesmysl',
      amountChoice: 'other',
      paidOn: on,
      paymentMethod: 'cash',
    })
    let html = dialogIn(await refused.text())

    assert.equal(refused.status, 422)
    assert.ok(textIn(html).includes('Zadejte částku vyšší než 0 Kč.'))
    let field = /<input[^>]*name="amount"[^>]*>/.exec(html)?.[0] ?? ''
    assert.match(field, /aria-invalid="true"/)
    assert.match(field, /value="nesmysl"/)
    assert.match(field, /autofocus/)
    assert.match(html, /<input(?=[^>]*value="other")(?=[^>]*checked)[^>]*>/)
    assert.match(html, /<input(?=[^>]*value="cash")(?=[^>]*checked)[^>]*>/)
    assert.deepEqual(await paymentsOf(id), [])
  })

  it('refuses no day and one that has not come', async () => {
    let { id } = await app.sent()
    let address = routes.invoices.markPaid.href({ id })

    let missing = await app.post(address, { amountChoice: 'whole', paidOn: '' })
    let future = await app.post(address, {
      amountChoice: 'whole',
      paidOn: today().add({ days: 1 }).toString(),
    })

    assert.equal(missing.status, 422)
    assert.ok(textIn(await missing.text()).includes('Vyplňte datum platby.'))
    assert.equal(future.status, 422)
    assert.ok(textIn(await future.text()).includes('Zadejte dnešní nebo dřívější datum platby.'))
  })

  it('is recorded once when it is sent twice', async () => {
    let { id } = await app.sent()
    let fields = { actKey: newKey(), amount: '50', amountChoice: 'other', paidOn: on }

    for (let press of [1, 2]) {
      let answered = await app.post(routes.invoices.markPaid.href({ id }), fields)
      assert.equal(answered.status, 303, `press ${press}`)
    }

    assert.equal((await paymentsOf(id)).length, 1)
  })

  it('is not recorded on an invoice that was paid while the dialog stood open', async () => {
    let { id } = await app.sent()
    let address = routes.invoices.markPaid.href({ id })
    await app.post(address, { amountChoice: 'whole', paidOn: on })

    let late = await app.post(address, { amount: '200', amountChoice: 'other', paidOn: on })

    assert.equal(late.status, 303)
    assert.equal((await paymentsOf(id)).length, 1)
    let page = textIn(await app.page(routes.invoices.detail.href({ id })))
    assert.ok(page.includes('už je celá zaplacená. Zadaná platba se nezapsala.'), page)
  })
})

describe('one recorded payment', () => {
  async function paidInTwo() {
    let { id } = await app.sent()
    let record = (amount: number, method: 'bank' | 'cash') =>
      app.repository.recordPayment(id, { actKey: null, amount, method, on: today() }, AUTHOR)
    await record(5000, 'bank')
    let { payments } = await record(2000, 'cash')
    let [first, second] = payments
    assert.ok(first !== undefined && second !== undefined)
    return { first, id, second }
  }

  it('is corrected in a dialog filled in from it, the other one left alone', async () => {
    let { first, id, second } = await paidInTwo()
    let address = routes.invoices.editPayment.href({ id, paymentId: second.id })
    let html = dialogIn(await app.page(address))

    assert.ok(textIn(html).includes('Upravit platbu faktury'))
    assert.ok(textIn(html).includes('Bez této platby zbývá zaplatit 150,00 Kč'), textIn(html))
    assert.match(html, /<input(?=[^>]*value="cash")(?=[^>]*checked)[^>]*>/)
    assert.match(html, /<input(?=[^>]*name="amount")(?=[^>]*value="20,00")[^>]*>/)

    let answered = await app.post(address, {
      amount: '30',
      amountChoice: 'other',
      paidOn: on,
      paymentMethod: 'bank',
    })
    assert.equal(answered.status, 303)
    let [kept, changed] = await paymentsOf(id)
    assert.deepEqual(kept, first)
    assert.equal(changed?.amount, 3000)
    assert.equal(changed?.method, 'bank')
  })

  it('is taken back from its dialog, and a second press is done too', async () => {
    let { first, id, second } = await paidInTwo()
    let remove = routes.invoices.removePayment.href({ id, paymentId: second.id })
    let html = await app.page(routes.invoices.askEditPayment.href({ id, paymentId: second.id }))
    assert.match(html, new RegExp(`<button[^>]*formaction="${remove}"`, 'i'))

    for (let press of [1, 2]) {
      assert.equal((await app.post(remove)).status, 303, `press ${press}`)
    }
    assert.deepEqual(await paymentsOf(id), [first])
  })

  it('stays as it was on an invoice written off while the dialog stood open', async () => {
    let { id, second } = await paidInTwo()
    let writeOff = { actKey: null, on: today(), reason: 'Odběratel v likvidaci / insolvenci' }
    await app.repository.writeOff(id, writeOff, AUTHOR)

    let address = routes.invoices.editPayment.href({ id, paymentId: second.id })
    let answered = await app.post(address, { amountChoice: 'whole', paidOn: on })

    assert.equal(answered.status, 303)
    assert.deepEqual((await paymentsOf(id)).at(-1), second)
    let page = textIn(await app.page(routes.invoices.detail.href({ id })))
    assert.ok(page.includes('je odepsaná. Změny platby se neuložily.'), page)
  })

  it('leads back to the invoice once it was taken back, and says so to an answer', async () => {
    let { id, second } = await paidInTwo()
    let address = routes.invoices.askEditPayment.href({ id, paymentId: second.id })
    await app.repository.removePayment(id, second.id, AUTHOR)

    let asked = await app.browser.get(address)
    assert.equal(asked.status, 303)
    assert.equal(asked.headers.get('location'), routes.invoices.detail.href({ id }))

    let answered = await app.post(address, { amount: '30', amountChoice: 'other', paidOn: on })
    assert.equal(answered.status, 303)
    let page = textIn(await app.page(routes.invoices.detail.href({ id })))
    assert.ok(page.includes('Platba, kterou upravujete, u dokladu už není.'))
  })
})
