import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  allocateDocumentNumber,
  compareDocumentNumbers,
  createNumberLedger,
  formatDocumentNumber,
  ledgerKey,
  MAX_SEQUENCE_PER_YEAR,
  parseDocumentNumber,
  reconcileNumberLedger,
} from './invoice-number.ts'

describe('formatDocumentNumber / parseDocumentNumber', () => {
  it('formats an invoice as YYYYNNNN', () => {
    assert.equal(formatDocumentNumber('invoice', 2026, 1), '20260001')
    assert.equal(formatDocumentNumber('invoice', 2026, 42), '20260042')
    assert.equal(formatDocumentNumber('invoice', 2026, 999), '20260999')
    assert.equal(formatDocumentNumber('invoice', 2026, MAX_SEQUENCE_PER_YEAR), '20269999')
  })

  it('formats a corrective document as ODDYYYYNNNN', () => {
    assert.equal(formatDocumentNumber('correction', 2026, 3), 'ODD20260003')
  })

  it('round-trips both series', () => {
    assert.deepEqual(parseDocumentNumber('20260001'), {
      sequence: 1,
      series: 'invoice',
      year: 2026,
    })
    assert.deepEqual(parseDocumentNumber('ODD20260003'), {
      sequence: 3,
      series: 'correction',
      year: 2026,
    })
  })

  /* The prefixed pattern has to be tried first, or the digits inside it would be
     read as an invoice number and the two series would collide. */
  it('does not mistake a corrective document for an invoice', () => {
    assert.equal(parseDocumentNumber('ODD20260003')?.series, 'correction')
  })

  it('rejects anything that is neither', () => {
    // `ODD2026001` has three sequence digits, which only an invoice of the spreadsheet may have.
    for (let value of ['', '202601', '202600011', 'abcdefg', '2026-0001', 'ODD2026001', ' ']) {
      assert.equal(parseDocumentNumber(value), null, `expected null for ${JSON.stringify(value)}`)
    }
  })

  it('reads a number of the spreadsheet, and never writes one', () => {
    assert.deepEqual(parseDocumentNumber('2026015'), {
      sequence: 15,
      series: 'invoice',
      year: 2026,
    })
    assert.equal(formatDocumentNumber('invoice', 2026, 15), '20260015')
  })

  it('tolerates surrounding whitespace, since sheet cells often carry it', () => {
    assert.deepEqual(parseDocumentNumber('  20260007 '), {
      sequence: 7,
      series: 'invoice',
      year: 2026,
    })
  })
})

describe('compareDocumentNumbers', () => {
  it('orders a year by its sequence, however many digits the number has', () => {
    let numbers = ['20270005', '2027004', '20280001', '2027010', '2026999']

    assert.deepEqual(numbers.toSorted(compareDocumentNumbers), [
      '2026999',
      '2027004',
      '20270005',
      '2027010',
      '20280001',
    ])
  })

  it('keeps the invoices before the corrective documents', () => {
    let numbers = ['ODD20260002', '20270001', 'ODD20260001', '20260009']

    assert.deepEqual(numbers.toSorted(compareDocumentNumbers), [
      '20260009',
      '20270001',
      'ODD20260001',
      'ODD20260002',
    ])
  })
})

describe('allocateDocumentNumber', () => {
  it('starts a fresh year at 0001', () => {
    let { number } = allocateDocumentNumber(createNumberLedger(), 'invoice', 2026)
    assert.equal(number, '20260001')
  })

  it('counts up within a year', () => {
    let ledger = createNumberLedger()
    let numbers: string[] = []

    for (let index = 0; index < 3; index += 1) {
      let allocation = allocateDocumentNumber(ledger, 'invoice', 2026)
      ledger = allocation.ledger
      numbers.push(allocation.number)
    }

    assert.deepEqual(numbers, ['20260001', '20260002', '20260003'])
  })

  it('keeps years independent', () => {
    let ledger = createNumberLedger()
    let first = allocateDocumentNumber(ledger, 'invoice', 2026)
    let second = allocateDocumentNumber(first.ledger, 'invoice', 2027)

    assert.equal(first.number, '20260001')
    assert.equal(second.number, '20270001')
  })

  /* The whole point of keying the ledger by series: issuing a corrective document
     must not spend an invoice number, and the other way round. */
  it('keeps the two series independent', () => {
    let ledger = createNumberLedger()

    let invoice = allocateDocumentNumber(ledger, 'invoice', 2026)
    let correction = allocateDocumentNumber(invoice.ledger, 'correction', 2026)
    let nextInvoice = allocateDocumentNumber(correction.ledger, 'invoice', 2026)

    assert.equal(invoice.number, '20260001')
    assert.equal(correction.number, 'ODD20260001')
    assert.equal(nextInvoice.number, '20260002')
  })

  it('does not mutate the ledger it was given', () => {
    let ledger = createNumberLedger()
    allocateDocumentNumber(ledger, 'invoice', 2026)

    assert.equal(ledger.size, 0)
  })

  it('refuses to go past 9999 in a year', () => {
    let ledger = createNumberLedger([[ledgerKey('invoice', 2026), MAX_SEQUENCE_PER_YEAR]])

    assert.throws(() => allocateDocumentNumber(ledger, 'invoice', 2026), /vyčerpal číselnou řadu/)
  })
})

describe('reconcileNumberLedger', () => {
  it('raises the mark to cover numbers already in the data', () => {
    let ledger = reconcileNumberLedger(createNumberLedger(), ['20260001', '20260007', '20260003'])

    assert.equal(allocateDocumentNumber(ledger, 'invoice', 2026).number, '20260008')
  })

  it('goes on after the numbers of the spreadsheet', () => {
    let ledger = reconcileNumberLedger(createNumberLedger(), ['2027003', '2027004'])

    assert.equal(allocateDocumentNumber(ledger, 'invoice', 2027).number, '20270005')
  })

  it('never lowers the mark', () => {
    let ledger = createNumberLedger([[ledgerKey('invoice', 2026), 10]])
    let reconciled = reconcileNumberLedger(ledger, ['20260001'])

    assert.equal(allocateDocumentNumber(reconciled, 'invoice', 2026).number, '20260011')
  })

  it('ignores values that are not document numbers', () => {
    let ledger = reconcileNumberLedger(createNumberLedger(), ['', 'draft', '20260002'])

    assert.equal(allocateDocumentNumber(ledger, 'invoice', 2026).number, '20260003')
  })

  it('sorts a mixed batch onto the right marks', () => {
    let ledger = reconcileNumberLedger(createNumberLedger(), ['20260007', 'ODD20260002'])

    assert.equal(allocateDocumentNumber(ledger, 'invoice', 2026).number, '20260008')
    assert.equal(allocateDocumentNumber(ledger, 'correction', 2026).number, 'ODD20260003')
  })
})

/*
 * The reason this module exists. The Apps Script version derives the next number
 * from the highest one present in the sheet, so removing the highest row hands its
 * number out a second time.
 */
describe('a number is never reused', () => {
  it('survives the highest invoice disappearing from the data', () => {
    let ledger = createNumberLedger()

    let first = allocateDocumentNumber(ledger, 'invoice', 2026)
    let second = allocateDocumentNumber(first.ledger, 'invoice', 2026)
    assert.deepEqual([first.number, second.number], ['20260001', '20260002'])

    // Somebody deletes the 20260002 row straight in the spreadsheet, so the data
    // now only knows about 20260001. The ledger must not follow it down.
    let afterDeletion = reconcileNumberLedger(second.ledger, ['20260001'])

    assert.equal(
      allocateDocumentNumber(afterDeletion, 'invoice', 2026).number,
      '20260003',
      'a deleted invoice must not release its number',
    )
  })

  it('survives a restart that loses the ledger, as far as the data allows', () => {
    // Worst case: the stored ledger is gone entirely and only the documents remain.
    // Reconciliation can then only reserve what it can still see — the gap left by
    // a deleted highest invoice reopens, which is exactly the Apps Script
    // behaviour and the reason the ledger is persisted rather than derived.
    let recovered = reconcileNumberLedger(createNumberLedger(), ['20260001', '20260002'])

    assert.equal(allocateDocumentNumber(recovered, 'invoice', 2026).number, '20260003')
  })

  it('holds across many allocations mixed with deletions', () => {
    let ledger = createNumberLedger()
    let issued: string[] = []

    for (let index = 0; index < 20; index += 1) {
      let allocation = allocateDocumentNumber(ledger, 'invoice', 2026)
      ledger = allocation.ledger
      issued.push(allocation.number)

      // Every third invoice is deleted right after being issued.
      if (index % 3 === 2) {
        ledger = reconcileNumberLedger(
          ledger,
          issued.filter((_, position) => position % 3 !== 2),
        )
      }
    }

    assert.equal(new Set(issued).size, issued.length, 'every allocated number must be unique')
    assert.equal(issued.at(-1), '20260020')
  })
})
