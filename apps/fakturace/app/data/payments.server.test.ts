import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { amountOutstanding, invoiceState, isOutstanding } from '../domain/invoice.ts'
import { isRepositoryError } from './invoice-repository.ts'
import { draft, emptyRepository, ISSUED_BY, issued, REFERENCE } from './test-data.server.ts'

describe('payments', () => {
  /**
   * The whole invoice, arriving on one day by bank transfer.
   *
   * `actKey` is the caller's so that a repeat can be handed over deliberately; null is the
   * ordinary case and means no question stood behind the call.
   */
  function inFull(invoice: { total: number }, on = REFERENCE, actKey: string | null = null) {
    return { actKey, amount: invoice.total, method: 'bank' as const, note: '', on }
  }

  it('records what arrived, and settles the invoice when it covers the total', async () => {
    let { invoice, repository } = await issued()
    let on = REFERENCE.add({ days: 3 })

    let paid = await repository.recordPayment(invoice.id, inFull(invoice, on), ISSUED_BY)

    assert.equal(paid.payments.length, 1)
    assert.equal(paid.payments[0]?.amount, invoice.total)
    assert.equal(paid.payments[0]?.on.toString(), on.toString())
    assert.ok(paid.payments[0]?.confirmed, 'a payment somebody typed is confirmed by typing it')
    assert.equal(invoiceState(paid, REFERENCE), 'paid')
  })

  /* The reason payments are records and not a flag: a part payment is neither
   paid nor unpaid, and both answers would be wrong. */
  it('leaves an invoice partly paid when less than the total arrives', async () => {
    let { invoice, repository } = await issued()

    let partly = await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: invoice.total - 1000, method: 'bank', on: REFERENCE },
      ISSUED_BY,
    )

    assert.equal(invoiceState(partly, REFERENCE), 'partial')
    assert.equal(amountOutstanding(partly), 1000)
    assert.ok(isOutstanding(partly), 'the rest is still owed')
  })

  it('adds up across several payments', async () => {
    let { invoice, repository } = await issued()
    let half = Math.floor(invoice.total / 2)

    await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: half, method: 'bank', on: REFERENCE },
      ISSUED_BY,
    )
    let settled = await repository.recordPayment(
      invoice.id,
      {
        actKey: null,
        amount: invoice.total - half,
        method: 'cash',
        on: REFERENCE.add({ days: 5 }),
      },
      ISSUED_BY,
    )

    assert.equal(settled.payments.length, 2)
    assert.equal(invoiceState(settled, REFERENCE), 'paid')
    assert.equal(amountOutstanding(settled), 0)
  })

  it('shows more than was asked for as overpaid', async () => {
    let { invoice, repository } = await issued()

    let over = await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: invoice.total + 60000, method: 'bank', on: REFERENCE },
      ISSUED_BY,
    )

    assert.equal(invoiceState(over, REFERENCE), 'overpaid')
    assert.equal(amountOutstanding(over), 0)
  })

  /* A settled invoice is not late, however old the date on it is. */
  it('stops an overdue invoice being overdue once it is settled', async () => {
    let { invoice, repository } = await issued()
    let afterDue = invoice.dueDate.add({ days: 20 })

    assert.equal(invoiceState(invoice, afterDue), 'overdue')

    let paid = await repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY)
    assert.equal(invoiceState(paid, afterDue), 'paid')
  })

  /*
   * A press whose answer never reached the browser looks exactly like one that never
   * left, so the confirm can be pressed twice. The key the question was drawn with is what
   * tells the two apart — and it has to be the key, because the figures cannot: the pair
   * below pays the same amount on the same day twice and both are meant.
   */
  describe('a second press of the same confirmation', () => {
    it('writes the payment once, and answers with the invoice as it already stood', async () => {
      let { invoice, repository } = await issued()

      let first = await repository.recordPayment(
        invoice.id,
        inFull(invoice, REFERENCE, 'press-1'),
        ISSUED_BY,
      )
      let again = await repository.recordPayment(
        invoice.id,
        inFull(invoice, REFERENCE, 'press-1'),
        ISSUED_BY,
      )

      assert.equal(again.payments.length, 1, 'the money was written twice')
      assert.deepEqual(again.payments[0]?.id, first.payments[0]?.id)
      assert.equal(
        again.history.filter((event) => event.kind === 'paid').length,
        1,
        'the trail gained a line for a payment that never arrived',
      )
    })

    it('is still two payments when the two presses are two questions', async () => {
      let { invoice, repository } = await issued()
      let half = Math.floor(invoice.total / 2)
      let sameAgain = { amount: half, method: 'bank' as const, on: REFERENCE }

      await repository.recordPayment(invoice.id, { ...sameAgain, actKey: 'press-1' }, ISSUED_BY)
      let twice = await repository.recordPayment(
        invoice.id,
        { ...sameAgain, actKey: 'press-2' },
        ISSUED_BY,
      )

      assert.equal(twice.payments.length, 2, 'two genuine payments were taken for one')
    })

    /* The bulk act and the scheduler send none, and two of those are two acts — otherwise
       a second instalment of the same size would silently vanish. */
    it('writes both when neither press carries a key', async () => {
      let { invoice, repository } = await issued()
      let half = Math.floor(invoice.total / 2)
      let instalment = {
        actKey: null,
        amount: half,
        method: 'bank' as const,
        on: REFERENCE,
      }

      await repository.recordPayment(invoice.id, instalment, ISSUED_BY)
      let twice = await repository.recordPayment(invoice.id, instalment, ISSUED_BY)

      assert.equal(twice.payments.length, 2)
    })

    /* The check runs before the state is looked at, so the answer is the one the first
       press got rather than a refusal about a state that press never met. */
    it('is answered even once the invoice has been cancelled since', async () => {
      let { invoice, repository } = await issued()
      let part = {
        actKey: 'press-1',
        amount: 1000,
        method: 'bank' as const,
        on: REFERENCE,
      }

      await repository.recordPayment(invoice.id, part, ISSUED_BY)
      await repository.cancelInvoice(invoice.id, ISSUED_BY)

      let again = await repository.recordPayment(invoice.id, part, ISSUED_BY)

      assert.equal(again.payments.length, 1)
      assert.equal(again.status, 'cancelled')
    })
  })

  it('drops every payment when the invoice goes back among the unpaid', async () => {
    let { invoice, repository } = await issued()
    await repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY)

    let back = await repository.removePayments(invoice.id, ISSUED_BY)

    assert.deepEqual(back.payments, [])
    assert.equal(invoiceState(back, REFERENCE), 'issued')
    assert.equal(back.status, 'issued', 'the document never moved, so there is nothing to restore')
  })

  it('records the amount as a figure and the method as prose', async () => {
    let { invoice, repository } = await issued()
    let paid = await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: 150000, method: 'cash', on: REFERENCE },
      ISSUED_BY,
    )

    let event = paid.history.at(-1)
    assert.equal(event?.kind, 'paid')
    /* The figure travels as a figure, because the card's sentence names the payment —
       *Platba 1 500 Kč — hotově* — and a sentence built from a table cannot read a number
       back out of prose. The word is the one prose uses, not the form's *Hotově*. */
    assert.equal(event?.amount, 150000)
    assert.equal(event?.detail, 'hotově')
  })

  it('keeps the method exactly as given', async () => {
    let { invoice, repository } = await issued()

    let paid = await repository.recordPayment(
      invoice.id,
      {
        actKey: null,
        amount: 500,
        method: 'offset',
        on: REFERENCE,
      },
      ISSUED_BY,
    )

    assert.equal(paid.payments[0]?.method, 'offset')
  })

  it('refuses a payment against a cancelled invoice', async () => {
    let { invoice, repository } = await issued()
    await repository.cancelInvoice(invoice.id, ISSUED_BY)

    await assert.rejects(
      () => repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY),
      isRepositoryError,
    )
  })

  it('refuses a payment against a draft, and a zero one against anything', async () => {
    let repository = await emptyRepository()
    let openDraft = await repository.createDraft(draft(), ISSUED_BY)

    await assert.rejects(
      () => repository.recordPayment(openDraft.id, inFull(openDraft), ISSUED_BY),
      isRepositoryError,
    )

    let { invoice } = await issued(repository)
    await assert.rejects(
      () =>
        repository.recordPayment(
          invoice.id,
          { actKey: null, amount: 0, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        ),
      isRepositoryError,
    )
  })

  describe('one payment at a time', () => {
    let later = REFERENCE.add({ days: 5 })

    /** An invoice settled in two instalments, a transfer and then cash five days later. */
    async function inTwo() {
      let { invoice, repository } = await issued()
      let half = Math.floor(invoice.total / 2)
      await repository.recordPayment(
        invoice.id,
        { actKey: null, amount: half, method: 'bank', on: REFERENCE },
        ISSUED_BY,
      )
      let settled = await repository.recordPayment(
        invoice.id,
        { actKey: null, amount: invoice.total - half, method: 'cash', on: later },
        ISSUED_BY,
      )
      let [first, second] = settled.payments
      assert.ok(first !== undefined && second !== undefined)

      return { first, invoice: settled, repository, second }
    }

    it('rewrites the second instalment and leaves the first as it was', async () => {
      let { first, invoice, repository, second } = await inTwo()
      let moved = REFERENCE.subtract({ days: 30 })

      let edited = await repository.updatePayment(
        invoice.id,
        second.id,
        { actKey: null, amount: second.amount, method: second.method, on: moved },
        ISSUED_BY,
      )

      assert.deepEqual(edited.payments[0], first)
      assert.equal(edited.payments[1]?.id, second.id, 'the payment keeps its id and its place')
      assert.equal(edited.payments[1]?.on.toString(), moved.toString())
      assert.equal(edited.payments.length, 2)
    })

    it('reads the state off the new sum, in both directions', async () => {
      let { invoice, repository, second } = await inTwo()

      let lowered = await repository.updatePayment(
        invoice.id,
        second.id,
        { actKey: null, amount: second.amount - 1000, method: second.method, on: second.on },
        ISSUED_BY,
      )
      assert.equal(invoiceState(lowered, REFERENCE), 'partial')

      let raised = await repository.updatePayment(
        invoice.id,
        second.id,
        { actKey: null, amount: second.amount + 1000, method: second.method, on: second.on },
        ISSUED_BY,
      )
      assert.equal(invoiceState(raised, REFERENCE), 'overpaid')
    })

    it('writes one line naming what moved, and the amount only once', async () => {
      let { invoice, repository, second } = await inTwo()

      let dated = await repository.updatePayment(
        invoice.id,
        second.id,
        { actKey: null, amount: second.amount, method: second.method, on: REFERENCE },
        ISSUED_BY,
      )
      let named = dated.history.at(-1)
      assert.equal(named?.kind, 'payment-edited')
      assert.equal(named?.amount, second.amount, 'an unchanged amount names the payment')
      assert.match(named?.detail ?? '', /^datum /)

      let priced = await repository.updatePayment(
        invoice.id,
        second.id,
        { actKey: null, amount: second.amount + 500, method: 'bank', on: REFERENCE },
        ISSUED_BY,
      )
      let pair = priced.history.at(-1)
      assert.equal(pair?.amount, null, 'the pair names the payment when the amount moved')
      assert.match(pair?.detail ?? '', /^částka .+ → .+, způsob hotově → převodem$/)
    })

    it('records nothing for a press that changes nothing', async () => {
      let { invoice, repository, second } = await inTwo()

      let same = await repository.updatePayment(
        invoice.id,
        second.id,
        { actKey: 'press-1', amount: second.amount, method: second.method, on: second.on },
        ISSUED_BY,
      )

      assert.equal(same.history.length, invoice.history.length)
    })

    it('answers a repeated press of one edit without a second line', async () => {
      let { invoice, repository, second } = await inTwo()
      let edit = {
        actKey: 'press-1',
        amount: second.amount,
        method: 'card' as const,
        on: later,
      }

      await repository.updatePayment(invoice.id, second.id, edit, ISSUED_BY)
      let again = await repository.updatePayment(invoice.id, second.id, edit, ISSUED_BY)

      assert.equal(again.history.filter((event) => event.kind === 'payment-edited').length, 1)
    })

    it('follows the edited date into the month the payment is counted in', async () => {
      let { invoice, repository } = await issued()
      let paid = await repository.recordPayment(
        invoice.id,
        { ...inFull(invoice), on: Temporal.PlainDate.from('2026-07-20') },
        ISSUED_BY,
      )
      let [payment] = paid.payments
      assert.ok(payment !== undefined)

      await repository.updatePayment(
        invoice.id,
        payment.id,
        { ...payment, on: Temporal.PlainDate.from('2026-06-18') },
        ISSUED_BY,
      )

      let inMonth = async (from: string, to: string) =>
        (
          await repository.listInvoicesPaidBetween(
            Temporal.PlainDate.from(from),
            Temporal.PlainDate.from(to),
          )
        ).some((found) => found.id === invoice.id)
      assert.ok(await inMonth('2026-06-01', '2026-06-30'))
      assert.ok(
        !(await inMonth('2026-07-01', '2026-07-31')),
        'the day of the edit counts for nothing',
      )
    })

    it('refuses an amount that is not money, and a payment that is not there', async () => {
      let { invoice, repository, second } = await inTwo()

      await assert.rejects(
        () =>
          repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: null, amount: 0, method: 'bank', on: REFERENCE },
            ISSUED_BY,
          ),
        (error: unknown) => isRepositoryError(error) && error.field === 'amount',
      )
      await assert.rejects(
        () =>
          repository.updatePayment(
            invoice.id,
            'nope',
            { actKey: null, amount: 100, method: 'bank', on: REFERENCE },
            ISSUED_BY,
          ),
        isRepositoryError,
      )
    })

    it('refuses to touch a payment on a cancelled invoice', async () => {
      let { invoice, repository } = await issued()
      let partly = await repository.recordPayment(
        invoice.id,
        { actKey: null, amount: 1000, method: 'bank', on: REFERENCE },
        ISSUED_BY,
      )
      let [payment] = partly.payments
      assert.ok(payment !== undefined)
      await repository.cancelInvoice(invoice.id, ISSUED_BY)

      await assert.rejects(
        () =>
          repository.updatePayment(invoice.id, payment.id, { ...payment, amount: 2000 }, ISSUED_BY),
        isRepositoryError,
      )
      await assert.rejects(
        () => repository.removePayment(invoice.id, payment.id, ISSUED_BY),
        isRepositoryError,
      )
    })

    it('takes one instalment back and leaves the other', async () => {
      let { first, invoice, repository, second } = await inTwo()

      let removed = await repository.removePayment(invoice.id, second.id, ISSUED_BY)

      assert.deepEqual(removed.payments, [first])
      assert.equal(invoiceState(removed, REFERENCE), 'partial')

      let line = removed.history.at(-1)
      assert.equal(line?.kind, 'payment-removed')
      assert.equal(line?.amount, second.amount)
      assert.equal(line?.detail, 'hotově')
    })

    it('leaves the invoice unpaid once the only payment is taken back', async () => {
      let { invoice, repository } = await issued()
      let paid = await repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY)
      let [payment] = paid.payments
      assert.ok(payment !== undefined)

      let removed = await repository.removePayment(invoice.id, payment.id, ISSUED_BY)

      assert.deepEqual(removed.payments, [])
      assert.equal(invoiceState(removed, REFERENCE), 'issued')
    })

    it('answers a second removal of the same payment as done', async () => {
      let { invoice, repository, second } = await inTwo()

      await repository.removePayment(invoice.id, second.id, ISSUED_BY)
      let again = await repository.removePayment(invoice.id, second.id, ISSUED_BY)

      assert.equal(again.history.filter((event) => event.kind === 'payment-removed').length, 1)
    })
  })
})

describe('listInvoicesPaidBetween', () => {
  it('finds an invoice by its payment’s date, whatever year it was issued in', async () => {
    let repository = await emptyRepository()
    let december = await issued(repository, {
      dueDate: Temporal.PlainDate.from('2025-12-29'),
      issueDate: Temporal.PlainDate.from('2025-12-15'),
    })
    let july = await issued(repository)

    await repository.recordPayment(
      december.invoice.id,
      {
        actKey: null,
        amount: 5000,
        method: 'bank',
        on: Temporal.PlainDate.from('2026-01-05'),
      },
      ISSUED_BY,
    )
    await repository.recordPayment(
      july.invoice.id,
      {
        actKey: null,
        amount: 5000,
        method: 'bank',
        on: Temporal.PlainDate.from('2027-01-05'),
      },
      ISSUED_BY,
    )

    let found = await repository.listInvoicesPaidBetween(
      Temporal.PlainDate.from('2026-01-01'),
      Temporal.PlainDate.from('2026-12-31'),
    )

    assert.deepEqual(
      found.map((invoice) => invoice.id),
      [december.invoice.id],
    )
    assert.ok(
      (await repository.listInvoices(2025)).some((one) => one.id === december.invoice.id),
      'the payment moved the invoice out of the year it was issued in',
    )
  })

  it('includes a payment on either end of the range', async () => {
    let repository = await emptyRepository()
    let first = await issued(repository)
    let last = await issued(repository)

    for (let [invoice, on] of [
      [first.invoice, '2026-07-01'],
      [last.invoice, '2026-07-31'],
    ] as const) {
      await repository.recordPayment(
        invoice.id,
        {
          actKey: null,
          amount: 5000,
          method: 'bank',
          on: Temporal.PlainDate.from(on),
        },
        ISSUED_BY,
      )
    }

    let found = await repository.listInvoicesPaidBetween(
      Temporal.PlainDate.from('2026-07-01'),
      Temporal.PlainDate.from('2026-07-31'),
    )
    assert.equal(found.length, 2)

    let none = await repository.listInvoicesPaidBetween(
      Temporal.PlainDate.from('2026-07-02'),
      Temporal.PlainDate.from('2026-07-30'),
    )
    assert.deepEqual(none, [])
  })
})
