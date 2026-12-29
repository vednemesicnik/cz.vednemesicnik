import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { invoiceState } from '../domain/invoice.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import { isRepositoryError } from './invoice-repository.ts'
import { draft, EDITOR, emptyRepository, ISSUED_BY, issued, REFERENCE } from './test-data.server.ts'

describe('issueCorrection', () => {
  let correction = {
    actKey: null,
    change: -5000,
    dueDate: null,
    issueDate: REFERENCE,
    reason: 'Chybí číslo projektu',
  }

  it('writes a document of its own with a number from the ODD run', async () => {
    let { invoice, repository } = await issued()

    let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

    assert.equal(document.series, 'correction')
    assert.equal(document.number, 'ODD20260001')
    assert.equal(document.status, 'issued', 'there is no draft stage — the original is already out')
    assert.deepEqual(document.corrects, { id: invoice.id, number: '20260001' })
    assert.equal(invoiceState(document, REFERENCE), 'correction')
  })

  /* The two runs are independent, which is the whole reason the ledger is keyed
   by series: correcting an invoice must not spend an invoice number. */
  it('does not disturb the invoice run', async () => {
    let { invoice, repository } = await issued()
    await repository.issueCorrection(invoice.id, correction, EDITOR)

    let next = await issued(repository)
    assert.equal(next.invoice.number, '20260002')
  })

  /* The change is stored with its sign, on the document and on its line alike: a decrease
     is below zero, so every surface prints what it reads rather than turning it round. */
  it('carries the reason as its single line, and the change with its sign as its total', async () => {
    let { invoice, repository } = await issued()

    let document = await repository.issueCorrection(invoice.id, correction, EDITOR)
    let stored = await repository.getInvoice(document.id)

    assert.equal(document.items.length, 1)
    assert.equal(document.items[0]?.description, 'Chybí číslo projektu')
    assert.equal(stored?.total, -5000)
    assert.equal(stored?.items[0]?.unitPrice, -5000)
    assert.equal(stored?.items[0]?.total, -5000)
  })

  it('stores an increase above zero', async () => {
    let { invoice, repository } = await issued()

    let document = await repository.issueCorrection(
      invoice.id,
      { ...correction, change: 5000, dueDate: REFERENCE },
      EDITOR,
    )
    let stored = await repository.getInvoice(document.id)

    assert.equal(stored?.total, 5000)
    assert.equal(stored?.items[0]?.total, 5000)
  })

  /* `7o`: an increase is a receivable billed weeks later by e-mail, so it is always paid by
     transfer and falls due on the day the form gave rather than on the invoice's term. */
  it('lists the corrective documents of the given invoices, and only those', async () => {
    let repository = await emptyRepository()
    let { invoice } = await issued(repository)
    let { invoice: other } = await issued(repository)
    let decrease = await repository.issueCorrection(invoice.id, correction, EDITOR)
    let increase = await repository.issueCorrection(
      invoice.id,
      { ...correction, change: 3500_00, dueDate: REFERENCE.add({ days: 14 }) },
      EDITOR,
    )
    await repository.cancelInvoice(decrease.id, ISSUED_BY)
    let elsewhere = await repository.issueCorrection(other.id, correction, EDITOR)

    let ids = (await repository.listCorrectionsFor([invoice.id])).map((one) => one.id).sort()

    assert.deepEqual(ids, [decrease.id, increase.id].sort(), 'a cancelled one is still listed')
    assert.deepEqual(
      (await repository.listCorrectionsFor([invoice.id, other.id])).length,
      3,
      `${elsewhere.number} was not listed for its own invoice`,
    )
    assert.deepEqual(await repository.listCorrectionsFor([]), [])
  })

  it('issues an increase as a transfer with its own due date', async () => {
    let { invoice, repository } = await issued()
    let dueDate = REFERENCE.add({ days: 14 })

    let document = await repository.issueCorrection(
      invoice.id,
      { ...correction, change: 3500_00, dueDate },
      EDITOR,
    )

    assert.equal(document.payment, 'bank')
    assert.equal(document.dueDate.toString(), dueDate.toString())
    assert.equal(invoiceState(document, REFERENCE), 'issued')
  })

  it('refuses an increase with no due date, or one before the issue date', async () => {
    let { invoice, repository } = await issued()

    await assert.rejects(
      () => repository.issueCorrection(invoice.id, { ...correction, change: 3500_00 }, EDITOR),
      (error: unknown) => isRepositoryError(error) && error.field === 'dueDate',
    )
    await assert.rejects(
      () =>
        repository.issueCorrection(
          invoice.id,
          { ...correction, change: 3500_00, dueDate: REFERENCE.subtract({ days: 1 }) },
          EDITOR,
        ),
      (error: unknown) => isRepositoryError(error) && error.field === 'dueDate',
    )
  })

  /* A receivable has to be closable: it takes a payment and a reminder like an invoice. */
  it('lets an increase be paid and reminded', async () => {
    let { invoice, repository } = await issued()
    let document = await repository.issueCorrection(
      invoice.id,
      { ...correction, change: 3500_00, dueDate: REFERENCE.add({ days: 14 }) },
      EDITOR,
    )

    let reminded = await repository.recordReminder(
      document.id,
      { isByHand: false, on: REFERENCE, to: 'ucetni@external.test', via: 'email' },
      ISSUED_BY,
    )
    assert.equal(reminded.reminders, 1)

    let paid = await repository.recordPayment(
      document.id,
      { actKey: null, amount: 3500_00, method: 'bank', on: REFERENCE },
      ISSUED_BY,
    )
    assert.equal(invoiceState(paid, REFERENCE), 'paid')
  })

  /* The corrected invoice's number is in the Údaje card and in the list, so a line
     naming it would carry nothing the screen does not — the same test as `issueInvoice`'s,
     run against the screen rather than against the lines around it. */
  it('opens its history with an actor and no number at all', async () => {
    let { invoice, repository } = await issued()

    let document = await repository.issueCorrection(invoice.id, correction, EDITOR)
    let event = document.history.at(-1)

    assert.equal(event?.kind, 'issued')
    assert.equal(event?.by, ISSUED_BY)
    assert.equal(event?.detail, '')
  })

  /* It corrects *that* document, so it has to name the same two sides even if the
   customer or the association has moved since. */
  it('copies both parties from the invoice it corrects', async () => {
    let { invoice, repository } = await issued()

    let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

    assert.deepEqual(document.customer, invoice.customer)
    assert.deepEqual(document.issuer, invoice.issuer)
  })

  it('leaves the corrected invoice untouched', async () => {
    let { invoice, repository } = await issued()
    await repository.issueCorrection(invoice.id, correction, EDITOR)

    let original = await repository.getInvoice(invoice.id)
    assert.equal(original?.number, '20260001')
    assert.equal(original?.status, 'issued')
    assert.equal(original?.history.length, invoice.history.length)
  })

  it('refuses a draft, a correction of a correction, and an empty reason', async () => {
    let repository = await emptyRepository()
    let openDraft = await repository.createDraft(draft(), ISSUED_BY)

    await assert.rejects(
      () => repository.issueCorrection(openDraft.id, correction, EDITOR),
      isRepositoryError,
    )

    let { invoice } = await issued(repository)
    let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

    await assert.rejects(
      () => repository.issueCorrection(document.id, correction, EDITOR),
      isRepositoryError,
    )
    /* These two name the control they are about, which is what puts the sentence under a
       field rather than over the card. Both implementations reach it through the one copy
       in `invoice-transitions.ts`, so it is a store guarantee and belongs here. */
    await assert.rejects(
      () => repository.issueCorrection(invoice.id, { ...correction, reason: '  ' }, EDITOR),
      (error: unknown) => isRepositoryError(error) && error.field === 'reason',
    )
    await assert.rejects(
      () => repository.issueCorrection(invoice.id, { ...correction, change: 0 }, EDITOR),
      (error: unknown) => isRepositoryError(error) && error.field === 'amount',
    )
  })

  /*
   * The sharpest case of a press made twice: a payment written twice can be
   * taken back with *Vrátit mezi nezaplacené*, and a second `ODD` number cannot. The key
   * sits on the document the press made rather than on the invoice it corrects, which is
   * why this is a store guarantee and belongs here.
   */
  it('answers a repeated confirmation with the document the first press issued', async () => {
    let { invoice, repository } = await issued()
    let press = { ...correction, actKey: 'press-1' }

    let first = await repository.issueCorrection(invoice.id, press, EDITOR)
    let again = await repository.issueCorrection(
      invoice.id,
      { ...press, change: -9900, reason: 'Něco jiného' },
      EDITOR,
    )

    assert.equal(again.id, first.id)
    assert.equal(again.number, 'ODD20260001')
    assert.equal(again.total, -5000, 'the repeat restated the document it was answered with')

    let against = (await repository.listInvoices(REFERENCE.year)).filter(
      (document) => document.corrects?.id === invoice.id,
    )
    assert.equal(against.length, 1, 'the second press issued a document of its own')

    let next = await repository.issueCorrection(
      invoice.id,
      { ...correction, actKey: 'press-2' },
      EDITOR,
    )
    assert.equal(next.number, 'ODD20260002', 'the repeat spent a number out of the ODD run')
  })

  /* The other half of the rule: `assertCorrectable` allows correcting one invoice more than
     once, so what must not be collapsed is two drawings of the question — and an act with no
     question behind it carries no key, which recognises nothing, including another null. */
  it('takes two drawings of the same figures as two documents', async () => {
    let { invoice, repository } = await issued()

    let first = await repository.issueCorrection(
      invoice.id,
      { ...correction, actKey: 'press-1' },
      EDITOR,
    )
    let second = await repository.issueCorrection(
      invoice.id,
      { ...correction, actKey: 'press-2' },
      EDITOR,
    )
    let keyless = await repository.issueCorrection(invoice.id, correction, EDITOR)
    let keylessAgain = await repository.issueCorrection(invoice.id, correction, EDITOR)

    assert.deepEqual(
      [first.number, second.number, keyless.number, keylessAgain.number],
      ['ODD20260001', 'ODD20260002', 'ODD20260003', 'ODD20260004'],
    )
  })
})

/*
 * The one act a corrective document has of its own, and the thing that takes the invoice's
 * *vrátit …* addendum off it — so the guarantees a store has to make about it are the same
 * shape as the write-off's below: one date, idempotent on the press, refused where the
 * document is not one it can be recorded against.
 */
describe('recordRefund', () => {
  let correction = {
    actKey: null,
    change: -5000,
    dueDate: null,
    issueDate: REFERENCE,
    reason: 'Plnění se neuskutečnilo',
  }

  /** An issued corrective document against a fresh invoice. */
  async function corrected(given?: InvoiceRepository) {
    let repository = given ?? (await emptyRepository())
    let { invoice } = await issued(repository)
    let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

    return { document, invoice, repository }
  }

  it('records the day the money went back, and nothing else', async () => {
    let { document, repository } = await corrected()

    let refunded = await repository.recordRefund(
      document.id,
      { actKey: null, on: REFERENCE },
      ISSUED_BY,
    )

    assert.equal(refunded.refund?.on.toString(), REFERENCE.toString())
    assert.equal(refunded.total, document.total, 'the document’s own amount moved')
    assert.equal(invoiceState(refunded, REFERENCE), 'correction', 'the tag moved')
  })

  /* `7n` prints the figure inside the sentence — *Zapsáno vrácení 45 000 Kč* — so it rides
     on the entry rather than being spelled into the detail. */
  it('puts the amount on the history entry', async () => {
    let { document, repository } = await corrected()

    let refunded = await repository.recordRefund(
      document.id,
      { actKey: null, on: REFERENCE },
      ISSUED_BY,
    )
    let event = refunded.history.at(-1)

    assert.equal(event?.kind, 'refunded')
    /* The size, as the sentence reads it: the document stores the decrease below zero. */
    assert.equal(event?.amount, Math.abs(document.total))
    assert.equal(event?.by, ISSUED_BY)
  })

  /* A lost answer means the same press arrives twice, and the second one must keep
     the first one's date rather than moving it to whatever the form says now. */
  it('keeps the first press when the same confirmation arrives again', async () => {
    let { document, repository } = await corrected()
    let pressed = { actKey: 'press-1', on: REFERENCE }

    await repository.recordRefund(document.id, pressed, ISSUED_BY)
    let again = await repository.recordRefund(
      document.id,
      { ...pressed, on: REFERENCE.add({ days: 9 }) },
      ISSUED_BY,
    )

    assert.equal(again.refund?.on.toString(), REFERENCE.toString())
    assert.equal(
      again.history.filter((event) => event.kind === 'refunded').length,
      1,
      'the trail says the money went back twice',
    )
  })

  /* A different press is a different act, and there is no way back from this one — so the
     second answer is refused rather than quietly destroying the first. */
  it('refuses a second refund under a key of its own', async () => {
    let { document, repository } = await corrected()
    await repository.recordRefund(document.id, { actKey: 'press-1', on: REFERENCE }, ISSUED_BY)

    await assert.rejects(
      () =>
        repository.recordRefund(
          document.id,
          { actKey: 'press-2', on: REFERENCE.add({ days: 1 }) },
          ISSUED_BY,
        ),
      /už je zapsané a nelze ho upravit ani zrušit/,
    )
  })

  it('refuses an invoice, which has payments rather than refunds', async () => {
    let { invoice, repository } = await issued()

    await assert.rejects(
      () => repository.recordRefund(invoice.id, { actKey: null, on: REFERENCE }, ISSUED_BY),
      /lze zapsat jen u opravného dokladu/,
    )
  })

  /* An increase is paid rather than refunded. */
  it('refuses a corrective document that raises the invoice', async () => {
    let { invoice, repository } = await issued()
    let increase = await repository.issueCorrection(
      invoice.id,
      { ...correction, change: 3500_00, dueDate: REFERENCE.add({ days: 14 }) },
      EDITOR,
    )

    await assert.rejects(
      () => repository.recordRefund(increase.id, { actKey: null, on: REFERENCE }, ISSUED_BY),
      /jen u opravného dokladu, který snižuje částku faktury/,
    )
  })

  /* Storno is the way out of a corrective document issued by mistake (`7j`), and nothing is
     owed back on a document that no longer stands. */
  it('refuses a cancelled corrective document', async () => {
    let { document, repository } = await corrected()
    await repository.cancelInvoice(document.id, ISSUED_BY)

    await assert.rejects(
      () => repository.recordRefund(document.id, { actKey: null, on: REFERENCE }, ISSUED_BY),
      /opravný doklad je stornovaný/,
    )
  })
})
