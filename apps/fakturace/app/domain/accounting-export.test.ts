import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { SheetCell } from '@vednemesicnik/server-kit/google/sheet-cells.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import { ACCOUNTING_EXPORT_HEADER, accountingExportRows } from './accounting-export.ts'
import type { Invoice } from './invoice.ts'

const TODAY = Temporal.PlainDate.from('2026-08-03')

function invoices(): Invoice[] {
  return createSeedState().invoices
}

function cellOf(row: readonly SheetCell[], heading: string): SheetCell {
  let index = ACCOUNTING_EXPORT_HEADER.indexOf(heading as never)
  assert.notEqual(index, -1, `the export has no column called ${heading}`)
  return row[index] ?? {}
}

function columnOf(row: readonly SheetCell[], heading: string): string {
  return String(Object.values(cellOf(row, heading).userEnteredValue ?? {})[0] ?? '')
}

describe('what the accountant is given', () => {
  it('gives every row the header promises, and no more', () => {
    for (let row of accountingExportRows(invoices(), TODAY)) {
      assert.equal(row.length, ACCOUNTING_EXPORT_HEADER.length)
    }
  })

  it('gives the accountant dates and amounts to sort and sum, and everything else as a text', () => {
    let kinds: Record<string, string> = {
      Částka: 'NUMBER',
      'Odepsáno dne': 'DATE',
      Splatnost: 'DATE',
      'Uhrazeno dne': 'DATE',
      Vystaveno: 'DATE',
      Zaplaceno: 'NUMBER',
      Zbývá: 'NUMBER',
    }
    for (let row of accountingExportRows(invoices(), TODAY)) {
      for (let heading of ACCOUNTING_EXPORT_HEADER) {
        let cell = cellOf(row, heading)
        if (cell.userEnteredValue === undefined) assert.equal(kinds[heading], 'DATE', heading)
        else {
          let { type } = cell.userEnteredFormat!.numberFormat
          assert.equal(type, kinds[heading] ?? 'TEXT', heading)
        }
      }
    }
  })

  /*
   * A draft has no number, no fixed amount and no legal existence. Putting one in front of
   * an accountant invites a question about a document that may never exist.
   */
  it('leaves drafts out', () => {
    let rows = accountingExportRows(invoices(), TODAY)
    let drafted = invoices().filter((invoice) => invoice.status === 'draft')

    assert.ok(drafted.length > 0, 'the fixtures no longer contain a draft to leave out')
    assert.ok(rows.every((row) => columnOf(row, 'Číslo dokladu') !== ''))
  })

  /*
   * A voided number is exactly what an accountant needs to see: a gap in a number series is
   * a question, and *Storno* is the answer to it.
   */
  it('keeps a cancelled document, and says that is what it is', () => {
    let cancelled = invoices().find((invoice) => invoice.status === 'cancelled')
    assert.ok(cancelled, 'the fixtures no longer contain a cancelled invoice')

    let row = accountingExportRows(invoices(), TODAY).find(
      (candidate) => columnOf(candidate, 'Číslo dokladu') === cancelled.number,
    )

    assert.ok(row, 'the cancelled document is missing from the export')
    assert.equal(columnOf(row, 'Stav'), 'Storno')
  })

  /* An accountant reads down a series looking for the gap, so the series is the order. */
  it('is ordered by document number, not by when it was issued', () => {
    let numbers = accountingExportRows(invoices(), TODAY).map((row) =>
      columnOf(row, 'Číslo dokladu'),
    )

    assert.deepEqual(
      numbers,
      numbers.toSorted((left, right) => left.localeCompare(right)),
    )
  })

  it('goes on after the shorter numbers of the old spreadsheet', () => {
    let [invoice] = invoices().filter(({ number }) => number !== null)
    let rows = accountingExportRows(
      ['20270005', '2027004', '2027003'].map((number) => ({ ...invoice!, number })),
      TODAY,
    )

    assert.deepEqual(
      rows.map((row) => columnOf(row, 'Číslo dokladu')),
      ['2027003', '2027004', '20270005'],
    )
  })

  it('splits what was paid from what is still owed', () => {
    let paid = invoices().find(
      (invoice) => invoice.payments.length > 0 && invoice.payments[0]?.confirmed,
    )
    assert.ok(paid, 'the fixtures no longer contain a paid invoice')

    let row = accountingExportRows(invoices(), TODAY).find(
      (candidate) => columnOf(candidate, 'Číslo dokladu') === paid.number,
    )

    assert.ok(row)
    assert.notEqual(columnOf(row, 'Zaplaceno'), '')
    assert.notEqual(columnOf(row, 'Uhrazeno dne'), '', 'a settled invoice carries its date')
  })

  it('writes an amount in crowns', () => {
    let [invoice] = invoices().filter(({ number, status }) => number !== null && status !== 'draft')
    let [row] = accountingExportRows([{ ...invoice!, payments: [], total: 123_450 }], TODAY)

    assert.equal(columnOf(row!, 'Částka'), '1234.5')
    assert.equal(columnOf(row!, 'Zaplaceno'), '0')
    assert.equal(columnOf(row!, 'Zbývá'), '1234.5')
  })
})

/* The accountant reads the same word as the customer: *Opravný doklad*, `27 Doklad - mezní stavy` 9d case 7. */
describe('a corrective document in the export', () => {
  it('is called what the sheet calls it', () => {
    let issued = invoices().find((invoice) => invoice.number !== null && invoice.status !== 'draft')
    assert.ok(issued, 'the fixtures no longer contain an issued invoice')

    let correction: Invoice = {
      ...issued,
      corrects: { id: issued.id, number: issued.number ?? '' },
      id: 'correction-1',
      number: 'ODD20260009',
      series: 'correction',
    }

    let row = accountingExportRows([...invoices(), correction], TODAY).find(
      (candidate) => columnOf(candidate, 'Číslo dokladu') === 'ODD20260009',
    )

    assert.ok(row, 'the corrective document is missing from the export')
    assert.equal(columnOf(row, 'Typ'), 'Opravný doklad')
  })
})
