import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import {
  ACCOUNTING_EXPORT_HEADER,
  ACCOUNTING_EXPORT_PARSED_COLUMNS,
  accountingExportRows,
} from './accounting-export.ts'
import type { Invoice } from './invoice.ts'

const TODAY = Temporal.PlainDate.from('2026-08-03')

function invoices(): Invoice[] {
  return createSeedState().invoices
}

function columnOf(row: readonly string[], heading: string): string {
  let index = ACCOUNTING_EXPORT_HEADER.indexOf(heading as never)
  assert.notEqual(index, -1, `the export has no column called ${heading}`)
  return row[index] ?? ''
}

describe('what the accountant is given', () => {
  it('gives every row the header promises, and no more', () => {
    for (let row of accountingExportRows(invoices(), TODAY)) {
      assert.equal(row.length, ACCOUNTING_EXPORT_HEADER.length)
    }
  })

  /*
   * Only dates and amounts are left for the sheet to parse. A name or an IČO parsed by it
   * runs as a formula when it starts with `=`, and 01234567 becomes 1234567.
   */
  it('lets the sheet parse only the dates and amounts', () => {
    for (let heading of ['Číslo dokladu', 'Odběratel', 'IČO', 'Objednávka', 'Opravuje']) {
      assert.ok(!(ACCOUNTING_EXPORT_PARSED_COLUMNS as readonly string[]).includes(heading), heading)
    }
    for (let heading of ACCOUNTING_EXPORT_PARSED_COLUMNS) {
      assert.ok(ACCOUNTING_EXPORT_HEADER.includes(heading), heading)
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

  /* Every cell is a string a person reads, because a spreadsheet cell has no types worth
   * relying on and a date that arrives as a number has to be un-formatted before use. */
  it('writes dates the way they are read', () => {
    let row = accountingExportRows(invoices(), TODAY)[0]
    assert.ok(row)

    assert.match(columnOf(row, 'Vystaveno'), /^\d{1,2}\. \d{1,2}\. \d{4}$/)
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
    assert.ok(row.includes('Opravný doklad'))
    assert.ok(!row.includes('Opravný daňový doklad'))
  })
})
