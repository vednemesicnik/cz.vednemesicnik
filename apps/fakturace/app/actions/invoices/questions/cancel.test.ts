import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { AUTHOR, EDITOR } from '../../../data/test-data.server.ts'
import { formatDate, today } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import {
  dialogIn,
  type QuestionsApp,
  startQuestionsApp,
  textIn,
  locationOf,
} from './questions-test.server.ts'

let app: QuestionsApp

before(async () => {
  app = await startQuestionsApp()
})

after(async () => {
  await app.close()
})

function cancelHref({ id }: Invoice): string {
  return routes.invoices.askCancel.href({ id })
}

async function questionAbout(invoice: Invoice): Promise<string> {
  return textIn(dialogIn(await app.page(cancelHref(invoice))))
}

async function corrected(change: number): Promise<Invoice> {
  let invoice = await app.sent()
  return app.repository.issueCorrection(
    invoice.id,
    {
      actKey: null,
      change,
      dueDate: change > 0 ? today().add({ days: 14 }) : null,
      issueDate: today(),
      reason: 'Oprava počtu kusů',
    },
    EDITOR,
  )
}

function pay({ id }: Invoice, amount: number): Promise<Invoice> {
  return app.repository.recordPayment(
    id,
    { actKey: null, amount, method: 'bank', on: today() },
    AUTHOR,
  )
}

describe('a cancellation', () => {
  it('names the customer, the amount and the term, and keeps its reason in the history', async () => {
    let invoice = await app.sent()
    let question = await questionAbout(invoice)

    assert.ok(question.includes(`Stornovat fakturu ${invoice.number}?`))
    assert.ok(question.includes('Testovací odběratel'))
    assert.ok(question.includes(`200,00 Kč · splatnost ${formatDate(invoice.dueDate)}`), question)

    let answered = await app.post(cancelHref(invoice), { reason: '  Vystaveno dvakrát ' })
    assert.equal(answered.status, 303)
    let stored = await app.repository.getInvoice(invoice.id)
    assert.equal(stored?.status, 'cancelled')
    assert.ok(stored?.history.some(({ detail }) => detail.includes('Vystaveno dvakrát')))
  })

  it('refuses no reason and one too long, with what was written', async () => {
    let invoice = await app.sent()
    let tooLong = 'a'.repeat(1001)

    let missing = await app.post(cancelHref(invoice), { reason: '' })
    let long = await app.post(cancelHref(invoice), { reason: tooLong })
    let html = await long.text()

    assert.equal(missing.status, 422)
    assert.ok(textIn(await missing.text()).includes('Uveďte důvod storna.'))
    assert.equal(long.status, 422)
    assert.ok(textIn(html).includes('Zkraťte důvod storna na nejvýše 1 000 znaků.'))
    assert.ok(html.includes(tooLong), 'what the person wrote is gone')
    assert.equal((await app.repository.getInvoice(invoice.id))?.status, 'sent')
  })

  it('calls a corrective document by its own name', async () => {
    let correction = await corrected(-5000)

    let question = await questionAbout(correction)

    assert.ok(question.includes(`Stornovat opravný doklad ${correction.number}?`))
  })
})

describe('a cancellation the payments stand in the way of', () => {
  it('says why and offers to take the payment back instead', async () => {
    let invoice = await app.sent()
    await pay(invoice, 20000)

    let html = dialogIn(await app.page(cancelHref(invoice)))
    let question = textIn(html)

    assert.ok(question.includes(`Fakturu ${invoice.number} zatím nelze stornovat`))
    assert.ok(question.includes(`Platba ze dne ${formatDate(today())} · 200,00 Kč`), question)
    assert.ok(question.includes('Platba zůstane v historii.'))
    assert.ok(question.includes('Pokud chcete platbu ponechat'))
    assert.match(html, /<button[^>]*>(<[^>]+>)*Odebrat platbu</)
    assert.ok(html.includes(`action="${routes.invoices.markUnpaid.href({ id: invoice.id })}"`))
    assert.doesNotMatch(html, />Stornovat</)
  })

  it('stands in the way of an invoice paid in part too', async () => {
    let invoice = await app.sent()
    await pay(invoice, 5000)

    let question = await questionAbout(invoice)
    assert.ok(question.includes(`Fakturu ${invoice.number} zatím nelze stornovat`), question)

    let answered = await app.post(cancelHref(invoice), { reason: 'Vystaveno dvakrát' })
    assert.equal(answered.status, 422)
    assert.equal((await app.repository.getInvoice(invoice.id))?.status, 'sent')
  })

  it('promises no return among the unpaid to one that is written off', async () => {
    let invoice = await app.sent()
    await pay(invoice, 5000)
    let writeOff = { actKey: null, on: today(), reason: 'Odběratel v likvidaci / insolvenci' }
    await app.repository.writeOff(invoice.id, writeOff, AUTHOR)

    let question = await questionAbout(invoice)
    assert.ok(question.includes('Odeberte platbu a pak znovu zvolte'), question)
    assert.ok(!question.includes('mezi nezaplacené'), question)
  })

  it('speaks of one payment over the total as of one', async () => {
    let invoice = await app.sent()
    await pay(invoice, 26000)

    assert.ok(
      (await questionAbout(invoice)).includes(`Platba ze dne ${formatDate(today())} · 260,00 Kč`),
    )
  })

  it('names several by their total', async () => {
    let invoice = await app.sent()
    await pay(invoice, 5000)
    await pay(invoice, 15000)

    let question = await questionAbout(invoice)

    assert.ok(question.includes('Platby celkem · 200,00 Kč'))
    assert.ok(question.includes('Platby zůstanou v historii.'))
  })

  it('takes the payments back where it was asked, and a second press is done too', async () => {
    let invoice = await app.sent()
    await pay(invoice, 20000)
    let back = `${routes.invoices.markUnpaid.href({ id: invoice.id })}?from=list&year=${today().year}`

    for (let press of [1, 2]) {
      let answered = await app.post(back)
      assert.equal(answered.status, 303, `press ${press}`)
      assert.equal(locationOf(answered), `${routes.invoices.index.href()}?year=${today().year}`)
    }
    assert.deepEqual((await app.repository.getInvoice(invoice.id))?.payments, [])
  })

  it('is what an answer sent anyway comes back as', async () => {
    let invoice = await app.sent()
    await pay(invoice, 20000)

    let answered = await app.post(cancelHref(invoice), { reason: 'Vystaveno dvakrát' })

    assert.equal(answered.status, 422)
    assert.ok(textIn(await answered.text()).includes('zatím nelze stornovat'))
    assert.equal((await app.repository.getInvoice(invoice.id))?.status, 'sent')
  })

  it('offers no correction of a corrective document', async () => {
    let increase = await corrected(5000)
    await pay(increase, 5000)

    let question = await questionAbout(increase)

    assert.ok(question.includes(`Opravný doklad ${increase.number} zatím nelze stornovat`))
    assert.ok(question.includes('se opravný doklad vrátí mezi nezaplacené'))
    assert.ok(!question.includes('místo storna'))
  })
})
