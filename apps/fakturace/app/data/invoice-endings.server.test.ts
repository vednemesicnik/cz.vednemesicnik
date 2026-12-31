import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { amountOutstanding, invoiceState, isOutstanding } from '../domain/invoice.ts'
import { isRepositoryError } from './invoice-repository.ts'
import { AUTHOR, draft, EDITOR, emptyRepository, issued, REFERENCE } from './test-data.server.ts'

const REASON = 'Vystaveno omylem'

describe('cancelInvoice', () => {
  it('marks it cancelled without removing it', async () => {
    let { invoice, repository } = await issued()

    let cancelled = await repository.cancelInvoice(invoice.id, REASON, AUTHOR)
    assert.equal(cancelled.status, 'cancelled')

    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.status, 'cancelled')
  })

  it('says why in the history', async () => {
    let { invoice, repository } = await issued()
    let cancelled = await repository.cancelInvoice(invoice.id, ` ${REASON} `, AUTHOR)
    let event = cancelled.history.at(-1)
    assert.deepEqual([event?.kind, event?.detail], ['cancelled', REASON])
  })

  it('refuses to cancel without a reason', async () => {
    let { invoice, repository } = await issued()
    await assert.rejects(
      () => repository.cancelInvoice(invoice.id, '  ', AUTHOR),
      (error: unknown) => isRepositoryError(error) && error.field === 'reason',
    )
    assert.equal((await repository.getInvoice(invoice.id))?.status, 'issued')
  })

  /* A cancelled invoice keeps its number — that is the whole point of cancelling
   rather than deleting. */
  it('does not release the number', async () => {
    let { invoice, repository } = await issued()
    await repository.cancelInvoice(invoice.id, REASON, AUTHOR)

    let second = await issued(repository)
    assert.equal(second.invoice.number, '20260002')
  })

  /* Reversing the payment is its own decision, and has to come first. */
  it('refuses to cancel a paid invoice until it is returned to unpaid', async () => {
    let { invoice, repository } = await issued()
    await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
      AUTHOR,
    )

    await assert.rejects(
      () => repository.cancelInvoice(invoice.id, REASON, AUTHOR),
      isRepositoryError,
    )

    await repository.removePayments(invoice.id, AUTHOR)
    let cancelled = await repository.cancelInvoice(invoice.id, REASON, AUTHOR)
    assert.equal(cancelled.status, 'cancelled')
  })

  /*
   * A draft has no number, went nowhere and is deleted rather than voided — so the two
   * marks the sheet can carry exclude each other, and no rule is needed for which of
   * them wins a page (`27 Doklad` 11, `02 Zkouška tvar a doklad - doklad` 05).
   */
  it('refuses to cancel a draft, which is deleted instead', async () => {
    let repository = await emptyRepository()
    let invoice = await repository.createDraft(draft(), EDITOR)

    await assert.rejects(
      () => repository.cancelInvoice(invoice.id, REASON, AUTHOR),
      isRepositoryError,
    )
  })

  it('refuses to cancel twice', async () => {
    let { invoice, repository } = await issued()
    await repository.cancelInvoice(invoice.id, REASON, AUTHOR)

    await assert.rejects(
      () => repository.cancelInvoice(invoice.id, REASON, AUTHOR),
      isRepositoryError,
    )
  })

  it('refuses to edit a cancelled invoice', async () => {
    let { invoice, repository } = await issued()
    await repository.cancelInvoice(invoice.id, REASON, AUTHOR)

    await assert.rejects(
      () => repository.updateInvoice(invoice.id, draft(), AUTHOR),
      isRepositoryError,
    )
  })

  it('makes a draft without a number out of a cancelled invoice', async () => {
    let { invoice, repository } = await issued()
    await repository.cancelInvoice(invoice.id, REASON, AUTHOR)

    let copy = await repository.duplicateInvoice(invoice.id, EDITOR)
    assert.equal(copy.status, 'draft')
    assert.equal(copy.number, null)
  })

  /* The one named exception to "no document number in a history line": the history above
     does not come with the copy and nothing on the screen draws where it came from, so
     this line is the only lasting trace of the origin. */
  it('keeps the number it was copied from, as the only trace of where it came from', async () => {
    let { invoice, repository } = await issued()

    let copy = await repository.duplicateInvoice(invoice.id, EDITOR)
    let event = copy.history.at(-1)

    assert.deepEqual(
      copy.history.map((entry) => entry.kind),
      ['created'],
      'the original trail stayed with the original',
    )
    assert.equal(event?.detail, 'z faktury 20260001')
  })
})

describe('deleteDraft', () => {
  it('removes a draft outright', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), EDITOR)

    await repository.deleteDraft(created.id)
    assert.equal(await repository.getInvoice(created.id), null)
  })

  it('refuses to delete an issued invoice', async () => {
    let { invoice, repository } = await issued()

    await assert.rejects(() => repository.deleteDraft(invoice.id), isRepositoryError)
  })
})

describe('writeOff', () => {
  let reason = { actKey: null, on: REFERENCE, reason: 'Odběratel v likvidaci' }

  /* As for a payment above — here nothing is doubled, but the date and the reason
     would be overwritten by the second press and the trail would carry it twice. */
  it('keeps the first press when the same confirmation arrives again', async () => {
    let { invoice, repository } = await issued()
    let pressed = { actKey: 'press-1', on: REFERENCE, reason: 'Odběratel v likvidaci' }

    await repository.writeOff(invoice.id, pressed, AUTHOR)
    let again = await repository.writeOff(
      invoice.id,
      { ...pressed, on: REFERENCE.add({ days: 9 }), reason: 'Něco jiného' },
      AUTHOR,
    )

    assert.equal(again.writeOff?.on.toString(), REFERENCE.toString())
    assert.equal(again.writeOff?.reason, 'Odběratel v likvidaci')
    assert.equal(
      again.history.filter((event) => event.kind === 'written-off').length,
      1,
      'the trail says it was written off twice',
    )
  })

  it('refuses another write-off and keeps the first one', async () => {
    let { invoice, repository } = await issued()
    await repository.writeOff(invoice.id, reason, AUTHOR)

    await assert.rejects(
      () => repository.writeOff(invoice.id, { ...reason, reason: 'Něco jiného' }, AUTHOR),
      /Faktura č\. \d+ už je odepsaná\. Vámi zadané datum a důvod se neuložily\.$/,
    )
    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.writeOff?.reason, reason.reason)
  })

  /* The distinction the design insists on: cancelling voids the document, writing
   off only stops chasing it. */
  it('leaves the document, its number and its amount alone', async () => {
    let { invoice, repository } = await issued()

    let off = await repository.writeOff(invoice.id, reason, AUTHOR)

    assert.equal(off.status, 'issued', 'the document itself has not moved')
    assert.equal(off.number, '20260001')
    assert.equal(off.total, invoice.total)
    assert.equal(invoiceState(off, REFERENCE), 'uncollectible')
  })

  it('stops it being owed, and stops it being overdue', async () => {
    let { invoice, repository } = await issued()
    let afterDue = invoice.dueDate.add({ days: 30 })

    assert.equal(invoiceState(invoice, afterDue), 'overdue')

    let off = await repository.writeOff(invoice.id, reason, AUTHOR)

    assert.ok(!isOutstanding(off))
    assert.equal(invoiceState(off, afterDue), 'uncollectible')
  })

  it('records the amount and the reason in the history', async () => {
    let { invoice, repository } = await issued()
    let part = 5000
    await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: part, method: 'bank', on: REFERENCE },
      AUTHOR,
    )
    let off = await repository.writeOff(invoice.id, reason, AUTHOR)

    assert.equal(off.history.at(-1)?.kind, 'written-off')
    assert.equal(off.history.at(-1)?.amount, invoice.total - part, 'not what was outstanding')
    assert.equal(off.history.at(-1)?.detail, 'Odběratel v likvidaci')
  })

  it('goes back, and the trail keeps both lines', async () => {
    let { invoice, repository } = await issued()
    await repository.writeOff(invoice.id, reason, AUTHOR)

    let back = await repository.reverseWriteOff(invoice.id, AUTHOR)

    assert.equal(back.writeOff, null)
    assert.ok(isOutstanding(back))
    assert.deepEqual(
      back.history.slice(-2).map((event) => [event.kind, event.amount]),
      [
        ['written-off', invoice.total],
        ['restored', invoice.total],
      ],
    )
  })

  it('goes back on its own when a payment arrives', async () => {
    let { invoice, repository } = await issued()
    let part = 5000
    await repository.writeOff(invoice.id, reason, AUTHOR)

    let paid = await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: part, method: 'bank', on: REFERENCE },
      AUTHOR,
    )

    assert.equal(paid.writeOff, null)
    assert.equal(invoiceState(paid, REFERENCE), 'partial')
    assert.equal(amountOutstanding(paid), invoice.total - part)
    assert.deepEqual(
      paid.history.slice(-3).map((event) => [event.kind, event.amount]),
      [
        ['written-off', invoice.total],
        ['paid', part],
        ['restored', invoice.total],
      ],
    )
  })

  it('refuses a draft, a settled invoice and an empty reason', async () => {
    let repository = await emptyRepository()
    let openDraft = await repository.createDraft(draft(), EDITOR)
    await assert.rejects(() => repository.writeOff(openDraft.id, reason, AUTHOR), isRepositoryError)

    let { invoice } = await issued(repository)
    await assert.rejects(
      () => repository.writeOff(invoice.id, { ...reason, reason: ' ' }, AUTHOR),
      isRepositoryError,
    )

    await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
      AUTHOR,
    )
    await assert.rejects(() => repository.writeOff(invoice.id, reason, AUTHOR), isRepositoryError)
  })
})
