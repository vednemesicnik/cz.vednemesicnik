import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import type { Invoice, Payment } from './invoice.ts'
import {
  CORRECTION_REASONS,
  OTHER_REASON,
  WRITE_OFF_REASONS,
  correctionAddendum,
  correctionDirection,
  correctionSize,
  awaitsHandover,
  compareByNewest,
  hasDueDateStarted,
  invoiceState,
  isOutstanding,
  isPaidInPerson,
  paidBetween,
  paidPeriod,
  paymentSentence,
  resolvedReason,
  settlementOf,
  stateLabel,
  variableSymbol,
  wasPressed,
} from './invoice.ts'

const TODAY = Temporal.PlainDate.from('2026-08-14')

function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, payments: [], ...overrides }
}

function aPayment(invoice: Invoice, amount: number): Payment {
  return {
    actKey: null,
    amount,
    confirmed: true,
    id: 'payment-1',
    method: 'cash',
    on: invoice.issueDate,
  }
}

/** The sentence as it reaches the page, which is how both surfaces set it. */
function sentenceOf(invoice: Invoice): string {
  let sentence = paymentSentence(invoice)
  assert.ok(sentence, 'the invoice carries no sentence')

  return `${sentence.opening} ${sentence.state} ${sentence.closing}`
}

describe('the sentence that stands where the QR code would be', () => {
  it('names the method the document carries', () => {
    assert.equal(
      sentenceOf(anInvoice({ payment: 'cash' })),
      'Částka se platí v hotovosti při předání.',
    )
    assert.equal(
      sentenceOf(anInvoice({ payment: 'card' })),
      'Částka se platí platební kartou při předání.',
    )
  })

  it('is not there at all when the money travels', () => {
    assert.equal(paymentSentence(anInvoice({ payment: 'bank' })), null)
  })

  /*
   * `9d` case 10: a corrective document sends money back, and the slot under its total is
   * `9d` case 7's — a sentence about the refund, not about how the original was paid.
   */
  it('is not there on a corrective document, however it was paid', () => {
    assert.equal(
      paymentSentence(anInvoice({ payment: 'cash', series: 'correction', total: -5000 })),
      null,
    )
  })
})

/*
 * The direction lives in the data: a corrective document stores its change with its sign, and
 * everything that treats a decrease differently from a raise asks this one question.
 */
describe('the order of a list of invoices', () => {
  it('has the drafts on top and the newest number under them, however long the numbers are', () => {
    let numbers = ['2027004', null, '20270005', '2027003', '20260012']
    let sorted = numbers.map((number) => anInvoice({ number })).toSorted(compareByNewest)

    assert.deepEqual(
      sorted.map(({ number }) => number),
      [null, '20270005', '2027004', '2027003', '20260012'],
    )
  })
})

describe('which way a corrective document moves its invoice', () => {
  it('reads the direction off the sign of what the document stores', () => {
    assert.equal(correctionDirection(anInvoice({ series: 'correction', total: -5000 })), 'decrease')
    assert.equal(correctionDirection(anInvoice({ series: 'correction', total: 5000 })), 'increase')
    assert.equal(correctionDirection(anInvoice({ total: 5000 })), null)
  })

  it('names the size without the direction', () => {
    assert.equal(correctionSize(anInvoice({ series: 'correction', total: -5000 })), 5000)
  })

  /* Nothing is owed on one and nothing is chased: it must not count towards Nezaplaceno, the
     unpaid filter, the bulk payment or a customer's outstanding sum. */
  it('owes nothing, whichever status it has', () => {
    for (let status of ['issued', 'sent'] as const) {
      assert.equal(
        isOutstanding(anInvoice({ series: 'correction', status, total: -5000 })),
        false,
        status,
      )
    }
    assert.equal(isOutstanding(anInvoice({ status: 'sent' })), true, 'an unpaid invoice still is')
  })

  /* `7o`: an increase is a receivable, so it is counted — on itself, once. */
  it('owes what it raises the invoice by', () => {
    assert.equal(
      isOutstanding(anInvoice({ series: 'correction', status: 'sent', total: 5000 })),
      true,
    )
  })
})

describe('a corrective document that raises the invoice', () => {
  function anIncrease(overrides: Partial<Invoice> = {}): Invoice {
    return anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      dueDate: TODAY.add({ days: 14 }),
      number: 'ODD20260004',
      payment: 'bank',
      series: 'correction',
      status: 'sent',
      total: 3500_00,
      ...overrides,
    })
  }

  it("goes through the invoice's states rather than standing as a fact", () => {
    assert.equal(invoiceState(anIncrease(), TODAY), 'sent')
    assert.equal(
      invoiceState(anIncrease({ dueDate: TODAY.subtract({ days: 1 }) }), TODAY),
      'overdue',
    )

    let increase = anIncrease()
    assert.equal(
      invoiceState({ ...increase, payments: [aPayment(increase, 1000_00)] }, TODAY),
      'partial',
    )
    assert.equal(
      invoiceState({ ...increase, payments: [aPayment(increase, increase.total)] }, TODAY),
      'paid',
    )
  })

  it('is paid under the number of the invoice it corrects', () => {
    assert.equal(variableSymbol(anIncrease()), '20260014')
    assert.equal(
      variableSymbol(anIncrease({ total: -3500_00 })),
      null,
      'a decrease asks for nothing',
    )
    assert.equal(variableSymbol(anInvoice({ number: '20260015' })), '20260015')
  })

  it('is paid by transfer, so no sentence about the counter stands on it', () => {
    assert.equal(isPaidInPerson(anIncrease()), false)
  })
})

describe('what an invoice still has open through its corrective documents', () => {
  let invoice = anInvoice({ id: 'i1', number: '20260014' })

  function aCorrectionOf(overrides: Partial<Invoice>): Invoice {
    return anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      id: 'c1',
      number: 'ODD20260003',
      payment: 'bank',
      series: 'correction',
      status: 'sent',
      ...overrides,
    })
  }

  it('is money to send back while a decrease waits for its refund', () => {
    assert.deepEqual(correctionAddendum(invoice, [aCorrectionOf({ total: -45000_00 })]), {
      amount: 45000_00,
      id: 'c1',
      kind: 'refund',
      number: 'ODD20260003',
    })
  })

  it('is what remains to come in while an increase is unpaid', () => {
    let increase = aCorrectionOf({ number: 'ODD20260004', total: 3500_00 })

    assert.deepEqual(
      correctionAddendum(invoice, [{ ...increase, payments: [aPayment(increase, 1000_00)] }]),
      { amount: 2500_00, id: 'c1', kind: 'top-up', number: 'ODD20260004' },
    )
  })

  it('is nothing once the money has moved, or when the document was cancelled', () => {
    let refunded = aCorrectionOf({ refund: { actKey: null, on: TODAY }, total: -45000_00 })
    let cancelled = aCorrectionOf({ status: 'cancelled', total: -45000_00 })
    let increase = aCorrectionOf({ total: 3500_00 })
    let paid = { ...increase, payments: [aPayment(increase, increase.total)] }

    assert.equal(correctionAddendum(invoice, [refunded, cancelled, paid]), null)
  })

  it("ignores another invoice's corrective documents, and names the newest open one", () => {
    let other = aCorrectionOf({ corrects: { id: 'i2', number: '20260015' }, total: -100_00 })
    let older = aCorrectionOf({ id: 'c1', number: 'ODD20260003', total: -45000_00 })
    let newer = aCorrectionOf({ id: 'c2', number: 'ODD20260004', total: 3500_00 })

    assert.equal(correctionAddendum(invoice, [newer, other, older])?.id, 'c2')
    assert.equal(correctionAddendum(invoice, [other]), null)
  })
})

describe('which form of the sentence a document gets', () => {
  it('says the amount was paid once nothing is left of it', () => {
    let invoice = anInvoice({ payment: 'cash' })

    assert.equal(
      sentenceOf({ ...invoice, payments: [aPayment(invoice, invoice.total)] }),
      'Částka byla zaplacena v hotovosti při předání.',
    )
  })

  /*
   * The remainder decides it, and a part payment leaves a remainder. There is no third
   * form: "byla zaplacena" of an amount half of which is still owed is untrue, and how
   * much has arrived is the totals' line to give.
   */
  it('says the amount is still being paid after a part payment', () => {
    let invoice = anInvoice({ payment: 'cash' })

    assert.equal(
      sentenceOf({ ...invoice, payments: [aPayment(invoice, invoice.total - 100)] }),
      'Částka se platí v hotovosti při předání.',
    )
  })

  /* Money nobody has accepted yet is not ours to count — `settledTotal` is the rule. */
  it('does not let an unconfirmed payment settle the amount', () => {
    let invoice = anInvoice({ payment: 'cash' })
    let proposed = { ...aPayment(invoice, invoice.total), confirmed: false }

    assert.equal(
      sentenceOf({ ...invoice, payments: [proposed] }),
      'Částka se platí v hotovosti při předání.',
    )
  })
})

describe('whether the money changes hands at the counter', () => {
  it('holds for cash and card, and for nothing else', () => {
    assert.ok(isPaidInPerson(anInvoice({ payment: 'cash' })))
    assert.ok(isPaidInPerson(anInvoice({ payment: 'card' })))
    assert.ok(!isPaidInPerson(anInvoice({ payment: 'bank' })))
    assert.ok(!isPaidInPerson(anInvoice({ payment: 'cash', series: 'correction', total: -5000 })))
  })
})

describe('the period Zaplaceno counts', () => {
  it('is the current month while the picker stands on the current year', () => {
    let period = paidPeriod(2026, Temporal.PlainDate.from('2026-07-14'))

    assert.equal(period.month, 7)
    assert.equal(period.from.toString(), '2026-07-01')
    assert.equal(period.to.toString(), '2026-07-31')
  })

  it('ends on the month’s own last day', () => {
    let period = paidPeriod(2028, Temporal.PlainDate.from('2028-02-10'))

    assert.equal(period.to.toString(), '2028-02-29')
  })

  it('is the whole year for any other year', () => {
    let period = paidPeriod(2025, Temporal.PlainDate.from('2026-07-14'))

    assert.equal(period.month, null)
    assert.equal(period.from.toString(), '2025-01-01')
    assert.equal(period.to.toString(), '2025-12-31')
  })
})

describe('the money that arrived in a period', () => {
  let from = Temporal.PlainDate.from('2026-07-01')
  let to = Temporal.PlainDate.from('2026-07-31')

  function paidOn(on: string, amount: number, overrides: Partial<Payment> = {}): Payment {
    return { ...aPayment(anInvoice(), amount), on: Temporal.PlainDate.from(on), ...overrides }
  }

  it('counts by the payment’s date, whatever year the invoice was issued in', () => {
    let lastYear = anInvoice({
      issueDate: Temporal.PlainDate.from('2025-12-15'),
      payments: [paidOn('2026-07-03', 450_000)],
      total: 450_000,
    })

    assert.deepEqual(paidBetween([lastYear], from, to), { count: 1, total: 450_000 })
  })

  it('includes both ends and nothing a day past either', () => {
    let invoice = anInvoice({
      payments: [
        paidOn('2026-06-30', 100),
        paidOn('2026-07-01', 1_000),
        paidOn('2026-07-31', 10_000),
        paidOn('2026-08-01', 100_000),
      ],
      total: 1_000_000,
    })

    assert.deepEqual(paidBetween([invoice], from, to), { count: 1, total: 11_000 })
  })

  it('counts a part payment as the part, and an overpayment as all of it', () => {
    let part = anInvoice({ payments: [paidOn('2026-07-10', 400_000)], total: 840_000 })
    let over = anInvoice({ payments: [paidOn('2026-07-11', 900_000)], total: 840_000 })

    assert.deepEqual(paidBetween([part, over], from, to), { count: 2, total: 1_300_000 })
  })

  it('leaves out money nobody has accepted yet', () => {
    let proposed = anInvoice({
      payments: [paidOn('2026-07-10', 400_000, { confirmed: false })],
      total: 400_000,
    })

    assert.deepEqual(paidBetween([proposed], from, to), { count: 0, total: 0 })
  })

  it('counts what arrived before a write-off and never the write-off itself', () => {
    let writtenOff = anInvoice({
      payments: [paidOn('2026-07-02', 100_000)],
      total: 840_000,
      writeOff: {
        actKey: null,
        on: Temporal.PlainDate.from('2026-07-20'),
        reason: 'Odběratel v likvidaci',
      },
    })

    assert.deepEqual(paidBetween([writtenOff], from, to), { count: 1, total: 100_000 })
  })

  it('counts nothing against a cancelled invoice', () => {
    let cancelled = anInvoice({
      payments: [paidOn('2026-07-02', 100_000)],
      status: 'cancelled',
      total: 840_000,
    })

    assert.deepEqual(paidBetween([cancelled], from, to), { count: 0, total: 0 })
  })
})

/**
 * The four places a key can have been recorded, and the one that is not an act on the document.
 *
 * `actKey` is the press that *made* it, which is what lets a corrective document — a row of its
 * own rather than a change to the invoice it corrects — recognise a second press at all.
 */
describe('whether a press has already been recorded', () => {
  it('sees the key a document was issued by', () => {
    assert.equal(wasPressed(anInvoice({ actKey: 'press-1' }), 'press-1'), true)
    assert.equal(wasPressed(anInvoice({ actKey: 'press-1' }), 'press-2'), false)
  })

  it('sees the keys of the acts performed on it', () => {
    let invoice = anInvoice()
    let payment = { ...aPayment(invoice, 5000), actKey: 'press-1' }

    assert.equal(wasPressed(anInvoice({ payments: [payment] }), 'press-1'), true)
    assert.equal(
      wasPressed(
        anInvoice({
          writeOff: { actKey: 'press-1', on: invoice.issueDate, reason: 'Nedobytná' },
        }),
        'press-1',
      ),
      true,
    )
  })

  /* Two acts nobody confirmed are two acts — the bulk *Označit zaplacené*, the scheduler — so a
     null matches nothing, including the null on the document in front of it. */
  it('recognises nothing by a key that is not there', () => {
    assert.equal(wasPressed(anInvoice({ actKey: null }), null), false)
    assert.equal(wasPressed(anInvoice({ actKey: 'press-1' }), null), false)
  })
})

/*
 * `applySend` moves the status to `sent` on whatever it is handed, and a corrective document is
 * now something it gets handed. What keeps the tag right is that `series` is read before
 * the status — otherwise a dobropis in the customer's inbox would come back reading *Odeslaná*,
 * and with it the whole invoice menu.
 */
describe('a corrective document that has gone out', () => {
  function aCorrection(overrides: Partial<Invoice> = {}): Invoice {
    return anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260003',
      series: 'correction',
      total: -5000,
      ...overrides,
    })
  }

  it('still reads as a corrective document, not as a sent invoice', () => {
    let gone = aCorrection({ sentOn: TODAY, sentVia: 'email', status: 'sent' })

    assert.equal(invoiceState(gone, TODAY), 'correction')
    assert.equal(stateLabel(invoiceState(gone, TODAY)), 'Opravný doklad')
  })

  /* Nothing is owed on one, so no term runs out on it however old the date is. */
  it('never falls past a due date', () => {
    let old = aCorrection({ dueDate: TODAY.subtract({ days: 60 }), status: 'sent' })

    assert.equal(invoiceState(old, TODAY), 'correction')
  })
})

/*
 * `Platba a akce dokladu` 7h with 7j and 7o: the column holds only what changes this invoice's
 * receivable. A decrease is a row in it, an increase is listed apart and never summed.
 */
describe('what the totals column of an invoice adds up to', () => {
  let invoice = anInvoice({ id: 'i1', number: '20260014', total: 45000_00 })
  let paid = { ...invoice, payments: [aPayment(invoice, 45000_00)] }

  function aCorrectionOf(overrides: Partial<Invoice>): Invoice {
    return anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      id: 'c1',
      number: 'ODD20260003',
      payment: 'bank',
      payments: [],
      series: 'correction',
      status: 'sent',
      ...overrides,
    })
  }

  it('is the total alone while nothing stands against it', () => {
    let settlement = settlementOf(invoice, [])

    assert.equal(settlement.hasBreakdown, false)
    assert.deepEqual(settlement.bottom, { amount: 45000_00, kind: 'unpaid' })
  })

  it('counts a decrease into what goes back, until the refund is written down', () => {
    let decrease = aCorrectionOf({ total: -45000_00 })

    let owed = settlementOf(paid, [decrease])
    assert.deepEqual(owed.decreases, [{ amount: -45000_00, id: 'c1', number: 'ODD20260003' }])
    assert.deepEqual(owed.bottom, { amount: 45000_00, kind: 'refund-owed' })

    let refunded = settlementOf(paid, [{ ...decrease, refund: { actKey: null, on: TODAY } }])
    assert.equal(refunded.bottom.kind, 'refunded')
    assert.equal(refunded.bottom.amount, 45000_00)
  })

  it('leaves an increase out of the sum and lists it apart while it is unpaid', () => {
    let increase = aCorrectionOf({ number: 'ODD20260004', total: 3500_00 })

    let settlement = settlementOf(paid, [increase])

    assert.deepEqual(settlement.bottom, { amount: 0, kind: 'unpaid' })
    assert.deepEqual(settlement.decreases, [])
    assert.deepEqual(settlement.openIncreases, [
      { amount: 3500_00, id: 'c1', number: 'ODD20260004' },
    ])
  })

  it('ignores a cancelled corrective document', () => {
    let settlement = settlementOf(paid, [aCorrectionOf({ status: 'cancelled', total: -45000_00 })])

    assert.deepEqual(settlement.bottom, { amount: 0, kind: 'unpaid' })
    assert.deepEqual(settlement.decreases, [])
  })
})

describe('the reason a choice and its box are stored as', () => {
  it('stores a listed option as its own text, whatever the box holds', () => {
    for (let option of WRITE_OFF_REASONS.filter((reason) => reason !== OTHER_REASON)) {
      assert.equal(resolvedReason(WRITE_OFF_REASONS, option, 'napsáno omylem'), option)
    }
  })

  it('stores the typed text in place of Jiný důvod', () => {
    assert.equal(
      resolvedReason(CORRECTION_REASONS, OTHER_REASON, '  škola zanikla '),
      'škola zanikla',
    )
  })

  it('leaves Jiný důvod with an empty box for the form to refuse', () => {
    assert.equal(resolvedReason(WRITE_OFF_REASONS, OTHER_REASON, '   '), null)
  })

  /* An empty or unknown value reaches the store as no reason, and the store says so. */
  it('treats no choice and a choice not on the list alike', () => {
    assert.equal(resolvedReason(WRITE_OFF_REASONS, '', 'škola zanikla'), '')
    assert.equal(resolvedReason(WRITE_OFF_REASONS, CORRECTION_REASONS[0]!, ''), '')
  })

  it('never stores the words Jiný důvod', () => {
    for (let options of [WRITE_OFF_REASONS, CORRECTION_REASONS]) {
      for (let choice of [...options, '']) {
        for (let custom of ['', OTHER_REASON, 'škola zanikla']) {
          let stored = resolvedReason(options, choice, custom)
          assert.ok(stored !== OTHER_REASON || custom === OTHER_REASON, `${choice} / ${custom}`)
        }
      }
    }
  })
})

/*
 * `5d`, *Splatnost a papír*: paper counts no days until it is handed over; e-mail counts from
 * issuing even unsent (`7c`). The date itself never moves.
 */
describe('when the days to the due date start counting', () => {
  let late = TODAY.add({ days: 30 })

  it('counts an unsent e-mail invoice from issuing', () => {
    let invoice = anInvoice({ delivery: 'email', sentOn: null, sentVia: null, status: 'issued' })

    assert.equal(hasDueDateStarted(invoice), true)
    assert.equal(invoiceState(invoice, late), 'overdue')
  })

  it('does not count paper that has not been handed over, printed or not', () => {
    for (let printedOn of [null, TODAY]) {
      let invoice = anInvoice({ delivery: 'print', printedOn, sentOn: null, status: 'issued' })

      assert.equal(hasDueDateStarted(invoice), false)
      assert.equal(invoiceState(invoice, late), 'issued')
    }
  })

  it('counts paper once it has been handed over, from the date on the document', () => {
    let invoice = anInvoice({
      delivery: 'print',
      printedOn: TODAY,
      sentOn: late,
      sentVia: 'in-person',
      status: 'sent',
    })

    assert.equal(hasDueDateStarted(invoice), true)
    assert.equal(invoiceState(invoice, late), 'overdue')
  })
})

describe('the paper invoice waiting for its handover', () => {
  it('is one issued with the print landing and not yet handed over', () => {
    let printed = anInvoice({ delivery: 'print', printedOn: TODAY, status: 'issued' })

    assert.equal(awaitsHandover(printed), true)
    assert.equal(awaitsHandover({ ...printed, printedOn: null }), false)
    assert.equal(awaitsHandover({ ...printed, status: 'sent' }), false)
    assert.equal(awaitsHandover({ ...printed, delivery: 'email' }), false)
  })
})
