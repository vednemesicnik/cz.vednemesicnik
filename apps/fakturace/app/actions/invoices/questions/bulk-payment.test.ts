import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { after, before, describe, it } from 'remix/test'

import { today } from '../../../domain/dates.ts'
import { routes } from '../../../routes.ts'
import {
  dialogIn,
  locationOf,
  type QuestionsApp,
  startQuestionsApp,
  textIn,
} from './questions-test.server.ts'

let app: QuestionsApp
let on = today().toString()
let address = routes.invoices.markSelectedPaid.href()
let list = `?year=${today().year}&status=unpaid`

before(async () => {
  app = await startQuestionsApp()
})

after(async () => {
  await app.close()
})

async function paidOn(id: string): Promise<number[]> {
  let invoice = await app.repository.getInvoice(id)
  return invoice?.payments.map(({ amount }) => amount) ?? []
}

describe('a payment of picked invoices', () => {
  it('names them with what they owe together, and pays the rest of each', async () => {
    let whole = await app.sent()
    let part = await app.sent()
    await app.post(routes.invoices.markPaid.href({ id: part.id }), {
      amount: '50',
      amountChoice: 'other',
      paidOn: on,
    })
    let selected = [whole.id, part.id]

    let question = dialogIn(
      await app.page(`${address}${list}&selected=${selected.join('&selected=')}`),
    )
    assert.ok(
      textIn(question).includes('2 faktury · Celkem zbývá zaplatit 350,00 Kč'),
      textIn(question),
    )
    assert.ok(textIn(question).includes(`${whole.number}, ${part.number}`))

    let answered = await app.post(address + list, {
      paidOn: on,
      paymentMethod: 'cash',
      selected,
    })
    assert.equal(answered.status, 303)
    assert.ok(locationOf(answered).endsWith(routes.invoices.index.href() + list))
    assert.deepEqual(await paidOn(whole.id), [20000])
    assert.deepEqual(await paidOn(part.id), [5000, 15000])
  })

  it('leaves out one that somebody settled meanwhile, and says so', async () => {
    let [settled, owed] = [await app.sent(), await app.sent()]
    await app.post(routes.invoices.markPaid.href({ id: settled.id }), {
      amountChoice: 'whole',
      paidOn: on,
    })

    await app.post(address, { paidOn: on, selected: [settled.id, owed.id] })

    assert.deepEqual(await paidOn(settled.id), [20000])
    assert.deepEqual(await paidOn(owed.id), [20000])
    let html = textIn(await app.page(routes.invoices.index.href()))
    assert.ok(html.includes('Platba se zapsala u 1 faktury. 1 faktura už byla zaplacená.'))

    let nothingLeft = await app.post(address, { paidOn: on, selected: [settled.id, owed.id] })
    assert.equal(nothingLeft.status, 422)
    assert.ok(
      textIn(await nothingLeft.text()).includes('Všechny vybrané faktury už jsou zaplacené'),
    )
  })

  it('is recorded once when it is sent twice', async () => {
    let { id } = await app.sent()
    let press = { actKey: newKey(), paidOn: on, selected: id }

    await app.post(address, press)
    let again = await app.post(address, press)

    assert.equal(again.status, 303)
    assert.deepEqual(await paidOn(id), [20000])
  })

  it('refuses a day that has not come and pays nothing', async () => {
    let { id } = await app.sent()
    let refused = await app.post(address, {
      paidOn: today().add({ days: 1 }).toString(),
      selected: id,
    })

    assert.equal(refused.status, 422)
    assert.ok(textIn(await refused.text()).includes('Zadejte dnešní nebo dřívější datum platby.'))
    assert.deepEqual(await paidOn(id), [])
  })

  it('leads back to the list when nothing is picked', async () => {
    let answered = await app.browser.get(address + list)

    assert.equal(answered.status, 303)
    assert.ok(locationOf(answered).endsWith(routes.invoices.index.href() + list))
  })
})
