import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { describeFinding } from './finding.ts'
import { readInvoiceRecords } from './invoice-records.ts'
import { type Cells, invoiceCells, itemCells, sheetCells, sheetsOf } from './test-sheets.ts'

function read(invoices: Cells[], items: Cells[]) {
  let sheets = sheetsOf(sheetCells({ Faktury: invoices, Položky: items }))
  return readInvoiceRecords(sheets.Faktury.rows, sheets.Položky.rows)
}

/** The problems of one invoice with these cells, over one correct line unless given others. */
function problemsWith(cells: Cells, items: Cells[] = [itemCells('2027001')]): string[] {
  let { problems } = read([invoiceCells('2027001', cells)], items)
  return problems.map(describeFinding)
}

describe('an invoice of the spreadsheet', () => {
  it('is read whole', () => {
    let { invoices, notices, problems } = read(
      [invoiceCells('2027001', { IČO: '1000006', Poznámka: 'Podle smlouvy.' })],
      [
        itemCells('2027001', {
          Celkem: '1 000,00',
          'Cena za jednotku': '1000',
          Množství: '1',
          Pořadí: '2',
        }),
        itemCells('2027001', { Celkem: '500,00', 'Cena za jednotku': '1 000,00', Množství: '0,5' }),
      ],
    )

    assert.deepEqual([notices, problems], [[], []])
    let [invoice] = invoices
    assert.equal(invoice?.customer.identificationNumber, '01000006')
    assert.equal(invoice?.issueDate.toString(), '2027-01-05')
    assert.equal(invoice?.dueDate.toString(), '2027-01-19')
    assert.equal(invoice?.note, 'Podle smlouvy.')
    assert.equal(invoice?.total, 150_000)
    assert.deepEqual(
      invoice?.items.map(({ position, quantity, total }) => [position, quantity, total]),
      [
        [1, 0.5, 50_000],
        [2, 1, 100_000],
      ],
    )
  })

  it('has the state with its day', () => {
    let outcomeOf = (cells: Cells) =>
      read([invoiceCells('2027001', cells)], [itemCells('2027001')]).invoices[0]?.outcome

    assert.deepEqual(outcomeOf({ Stav: '' }), { kind: 'unpaid' })
    assert.deepEqual(outcomeOf({ 'Datum úhrady': '12. 1. 2027', Stav: 'Uhrazeno' }), {
      kind: 'paid',
      on: Temporal.PlainDate.from('2027-01-12'),
    })
    assert.deepEqual(outcomeOf({ 'Naposledy upraveno': '9. 1. 2027 8:00:00', Stav: 'Storno' }), {
      kind: 'cancelled',
      on: Temporal.PlainDate.from('2027-01-09'),
    })
  })

  it('is refused for a cell that cannot be read, which is named and not quoted', () => {
    let { invoices } = read([invoiceCells('2027001', { Celkem: 'x' })], [itemCells('2027001')])
    assert.deepEqual(invoices, [])
    assert.deepEqual(problemsWith({ Celkem: 'patnáct', 'Datum vystavení': '1/5/2027' }), [
      'Faktury, row 2, Datum vystavení: it is not a day such as 5. 8. 2026 or 2026-08-05.',
      'Faktury, row 2, Celkem: it is not an amount such as 1 234,50.',
    ])
    assert.deepEqual(problemsWith({ Odběratel: '' }), ['Faktury, row 2, Odběratel: it is empty.'])
  })

  it('is refused when its state and its days disagree', () => {
    assert.deepEqual(problemsWith({ Stav: 'Uhrazeno' }), [
      'Faktury, row 2, Datum úhrady: it is empty.',
    ])
    assert.deepEqual(problemsWith({ 'Datum úhrady': '12. 1. 2027' }), [
      'Faktury, row 2, Datum úhrady: the invoice is not marked as paid.',
    ])
    assert.deepEqual(problemsWith({ 'Naposledy upraveno': '', Stav: 'Storno' }), [
      'Faktury, row 2, Naposledy upraveno: it is empty.',
    ])
    assert.deepEqual(problemsWith({ Stav: 'Zaplaceno' }), [
      'Faktury, row 2, Stav: it is none of Neuhrazeno, Uhrazeno and Storno.',
    ])
  })

  it('is refused with a number of another shape or another variable symbol', () => {
    let { problems } = read(
      [invoiceCells('20270001'), invoiceCells('', { Odběratel: 'ZŠ Příklad 11' })],
      [itemCells('20270001')],
    )
    assert.deepEqual(problems.map(describeFinding), [
      'Faktury, row 2, Číslo faktury: it does not have seven digits.',
      'Faktury, row 3, Číslo faktury: it does not have seven digits.',
      'Faktury, row 3, Číslo faktury: the list Položky has no line of it.',
    ])
    assert.deepEqual(problemsWith({ 'Variabilní symbol': '2027002' }), [
      'Faktury, row 2, Variabilní symbol: it is not the number of the invoice.',
    ])
  })

  it('is refused with the number or the file of another one', () => {
    let { problems } = read(
      [
        invoiceCells('2027001'),
        invoiceCells('2027001'),
        invoiceCells('2027002', { 'ID souboru': 'soubor-2027001' }),
      ],
      [itemCells('2027001'), itemCells('2027002')],
    )
    assert.deepEqual(problems.map(describeFinding), [
      'Faktury, row 3, Číslo faktury: a row above has the same one.',
      'Faktury, row 3, ID souboru: a row above has the same one.',
      'Faktury, row 4, ID souboru: a row above has the same one.',
    ])
  })

  it('is refused when its lines are missing or do not add up', () => {
    assert.deepEqual(problemsWith({}, []), [
      'Faktury, row 2, Číslo faktury: the list Položky has no line of it.',
    ])
    assert.deepEqual(problemsWith({ Celkem: '1 600,00' }), [
      'Faktury, row 2, Celkem: it is not the sum of the lines.',
    ])
    assert.deepEqual(problemsWith({}, [itemCells('2027001'), itemCells('2027009')]), [
      'Položky, row 3, Číslo faktury: the list Faktury has no such invoice.',
    ])
  })

  /* The spreadsheet counted the line from 0,333 hours and kept 0,33. */
  it('takes a line counted from a quantity with more digits than the sheet kept, and says so', () => {
    let line = itemCells('2027001', {
      Celkem: '333,00',
      'Cena za jednotku': '1 000,00',
      Množství: '0,33',
    })
    let { notices, problems } = read([invoiceCells('2027001', { Celkem: '333,00' })], [line])
    assert.deepEqual(problems, [])
    assert.deepEqual(notices.map(describeFinding), [
      'Položky, row 2, Celkem: it is the quantity times the price only roughly, as with a rounded quantity.',
    ])
  })

  it('is refused when the format of a cell hides a part of the price', () => {
    let price = { 'Cena za jednotku': '1 000', Množství: '4' }
    let line = itemCells('2027001', { ...price, Celkem: '4 002,00' })
    assert.deepEqual(problemsWith({ Celkem: '4 002,00' }, [line]), [
      'Položky, row 2, Celkem: it is not the quantity times the price. Show the price whole, and write the quantity whole if it was rounded.',
    ])
  })

  it('gets a notice when a whole column has no hellers, since its format may hide them', () => {
    let line = itemCells('2027001', { Celkem: '1 500', 'Cena za jednotku': '750' })
    let { notices } = read([invoiceCells('2027001', { Celkem: '1 500 Kč' })], [line])
    assert.deepEqual(
      notices.map(({ column, sheet }) => `${sheet}: ${column}`),
      ['Faktury: Celkem', 'Položky: Cena za jednotku', 'Položky: Celkem'],
    )
  })

  it('only gets a notice for what stays as the spreadsheet has it', () => {
    let { invoices, notices } = read(
      [invoiceCells('2026009', { 'ID souboru': '', IČO: 'zahraniční' })],
      [itemCells('2026009')],
    )
    assert.equal(invoices.length, 1)
    assert.deepEqual(notices.map(describeFinding), [
      'Faktury, row 2, IČO: it does not have eight digits.',
      'Faktury, row 2, ID souboru: there is no PDF, so the invoice will have none.',
      'Faktury, row 2, Datum vystavení: its year is not the one in the number. Fakturace lists it by this day.',
    ])
  })
})
