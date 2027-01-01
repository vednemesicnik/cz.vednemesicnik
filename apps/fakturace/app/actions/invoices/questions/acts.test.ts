import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { draft, EDITOR } from '../../../data/test-data.server.ts'
import { today } from '../../../domain/dates.ts'
import { type Invoice, WRITE_OFF_REASONS } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import {
  dialogIn,
  type QuestionsApp,
  startQuestionsApp,
  textIn,
  locationOf,
} from './questions-test.server.ts'

let app: QuestionsApp
let on = today().toString()

before(async () => {
  app = await startQuestionsApp()
})

after(async () => {
  await app.close()
})

async function overdue(): Promise<Invoice> {
  let issueDate = today().subtract({ days: 60 })
  return app.sent({ dueDate: issueDate.add({ days: 14 }), issueDate })
}

describe('a write-off taken back', () => {
  it('leads back to the list it was chosen in, and a second press is done too', async () => {
    let { id } = await overdue()
    await app.post(routes.invoices.writeOff.href({ id }), {
      reason: WRITE_OFF_REASONS[0] ?? '',
      writtenOffOn: on,
    })
    let list = `${routes.invoices.index.href()}?year=${today().year}&page=2`

    for (let press of [1, 2]) {
      let answered = await app.post(
        `${routes.invoices.restore.href({ id })}?from=list&year=${today().year}&page=2`,
      )
      assert.equal(answered.status, 303, `press ${press}`)
      assert.equal(locationOf(answered), list)
    }
    assert.equal((await app.repository.getInvoice(id))?.writeOff, null)
  })
})

describe('a write-off', () => {
  it('offers the usual reasons after an empty choice', async () => {
    let { id } = await overdue()
    let html = dialogIn(await app.page(routes.invoices.askWriteOff.href({ id })))

    let values = [...html.matchAll(/<option[^>]*value="([^"]*)"/g)].map(([, value]) => value)
    assert.deepEqual(values, ['', ...WRITE_OFF_REASONS])
  })

  it('refuses no reason, and Jiný důvod without its words, with the choice kept', async () => {
    let { id } = await overdue()
    let address = routes.invoices.writeOff.href({ id })

    let missing = await app.post(address, { reason: '', writtenOffOn: on })
    let unwritten = await app.post(address, { reason: 'Jiný důvod', writtenOffOn: on })
    let html = dialogIn(await unwritten.text())

    assert.equal(missing.status, 422)
    assert.match(dialogIn(await missing.text()), /<select(?=[^>]*aria-invalid="true")[^>]*>/)
    assert.equal(unwritten.status, 422)
    assert.ok(textIn(html).includes('Napište vlastní důvod'))
    assert.match(html, /<option(?=[^>]*selected)(?=[^>]*value="Jiný důvod")[^>]*>/)
    assert.equal((await app.repository.getInvoice(id))?.writeOff, null)
  })

  it('writes the invoice off with the reason written for it', async () => {
    let { id } = await overdue()

    let answered = await app.post(routes.invoices.writeOff.href({ id }), {
      customReason: 'škola zanikla',
      reason: 'Jiný důvod',
      writtenOffOn: on,
    })

    assert.equal(answered.status, 303)
    let stored = await app.repository.getInvoice(id)
    assert.equal(stored?.writeOff?.reason, 'škola zanikla')
    assert.equal(stored?.writeOff?.on.toString(), on)
  })
})

describe('a return for correction', () => {
  it('unlocks the invoice and opens its form, wherever it was asked', async () => {
    let { id } = await app.sent()
    let address = `${routes.invoices.returnForCorrection.href({ id })}?from=list&year=${today().year}`

    let answered = await app.post(address, { reason: 'Chybí číslo objednávky', returnedOn: on })

    assert.equal(answered.status, 303)
    assert.equal(locationOf(answered), routes.invoices.edit.href({ id }))
    assert.equal(
      (await app.repository.getInvoice(id))?.returnedForCorrection?.reason,
      'Chybí číslo objednávky',
    )
  })

  it('refuses no reason and a day that has not come', async () => {
    let { id } = await app.sent()
    let address = routes.invoices.returnForCorrection.href({ id })

    let missing = await app.post(address, { reason: '', returnedOn: on })
    let future = await app.post(address, {
      reason: 'Chybí číslo objednávky',
      returnedOn: today().add({ days: 1 }).toString(),
    })
    let html = await future.text()

    assert.equal(missing.status, 422)
    assert.ok(textIn(await missing.text()).includes('Popište, co je na faktuře špatně.'))
    assert.equal(future.status, 422)
    assert.ok(textIn(html).includes('Zadejte dnešní nebo dřívější datum vrácení.'))
    assert.ok(dialogIn(html).includes('Chybí číslo objednávky'), 'the reason is gone')
  })
})

describe('a refund', () => {
  it('is recorded on the corrective document', async () => {
    let invoice = await app.sent()
    let { id } = await app.repository.issueCorrection(
      invoice.id,
      { actKey: null, change: -5000, dueDate: null, issueDate: today(), reason: 'Chybí položka' },
      EDITOR,
    )
    let address = routes.invoices.refund.href({ id })

    let refused = await app.post(address, { refundedOn: '' })
    assert.equal(refused.status, 422)
    assert.ok(textIn(await refused.text()).includes('Vyplňte datum vrácení.'))

    assert.equal((await app.post(address, { refundedOn: on })).status, 303)
    let question = await app.browser.get(address)
    assert.equal(question.status, 303, 'a refund recorded already is asked about again')
  })
})

describe('a discarded draft', () => {
  it('is gone, and leads back to a list rather than to its own page', async () => {
    let { id } = await app.repository.createDraft(draft(), EDITOR)

    let answered = await app.post(routes.invoices.discard.href({ id }))

    assert.equal(answered.status, 303)
    assert.ok(locationOf(answered).startsWith(routes.invoices.index.href()))
    assert.ok(!locationOf(answered).includes(id))
    assert.equal(await app.repository.getInvoice(id), null)
  })
})
