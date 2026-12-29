import type { BillingParty, InvoiceItem } from '../../app/domain/invoice.ts'
import { sumItems } from '../../app/domain/invoice.ts'
import type { Hellers } from '../../app/domain/public/money.ts'
import { readBilledParty } from './billed-party.ts'
import type { Finding, SheetName } from './finding.ts'
import { readItemRecords } from './item-records.ts'
import { createRowReader, type RowReader, type SheetRow } from './sheet-table.ts'

/** What became of an invoice of the spreadsheet, with the day of it where there is one. */
export type SheetOutcome =
  | { kind: 'cancelled'; on: Temporal.PlainDate }
  | { kind: 'paid'; on: Temporal.PlainDate }
  | { kind: 'unpaid' }

/** A row of `Faktury` with its lines from `Položky`. */
export type SheetInvoice = {
  customer: BillingParty
  deliveryEmail: string
  dueDate: Temporal.PlainDate
  /** Of the PDF on Drive, empty when the spreadsheet names none. */
  fileId: string
  issueDate: Temporal.PlainDate
  /** The account of whoever issued it. */
  issuedBy: string
  items: InvoiceItem[]
  note: string
  number: string
  outcome: SheetOutcome
  row: number
  total: Hellers
}

export type InvoiceRecords = {
  invoices: SheetInvoice[]
  notices: Finding[]
  problems: Finding[]
}

const NUMBER_PATTERN = /^\d{7}$/

/** Reads `Faktury` and `Položky` together. An invoice with a problem is left out of the result. */
export function readInvoiceRecords(
  invoiceRows: readonly SheetRow[],
  itemRows: readonly SheetRow[],
): InvoiceRecords {
  let numbers = new Set(invoiceRows.map(({ cells }) => cells['Číslo faktury'] ?? ''))
  let { itemsOf, notices, problems } = readItemRecords(itemRows, numbers)
  notices.push(
    ...findHiddenHellers('Faktury', invoiceRows, ['Celkem']),
    ...findHiddenHellers('Položky', itemRows, ['Cena za jednotku', 'Celkem']),
  )
  let records: InvoiceRecords = { invoices: [], notices, problems }
  let taken = { files: new Set<string>(), numbers: new Set<string>() }

  for (let sheetRow of invoiceRows) {
    let before = problems.length
    let reader = createRowReader('Faktury', sheetRow, problems)
    let number = reader.text('Číslo faktury')
    refuseNumber(reader, number, taken.numbers)
    refuseFile(reader, taken.files)

    let issueDate = reader.day('Datum vystavení')
    let dueDate = reader.day('Datum splatnosti')
    let total = reader.amount('Celkem')
    let outcome = readOutcome(reader)
    let customer = readBilledParty('Faktury', sheetRow, 'Odběratel', records.notices)
    if (customer.name === '') reader.refuse('Odběratel', 'it is empty.')

    let items = itemsOf.get(number)
    if (items === undefined) reader.refuse('Číslo faktury', 'the list Položky has no line of it.')
    else if (items !== null && total !== null && sumItems(items) !== total) {
      reader.refuse('Celkem', 'it is not the sum of the lines.')
    }

    if (
      problems.length > before ||
      issueDate === null ||
      dueDate === null ||
      total === null ||
      outcome === null ||
      items == null
    ) {
      continue
    }

    let invoice: SheetInvoice = {
      customer,
      deliveryEmail: reader.text('E-mail'),
      dueDate,
      fileId: reader.text('ID souboru'),
      issueDate,
      issuedBy: reader.text('Vystavil').toLowerCase(),
      items,
      note: reader.text('Poznámka'),
      number,
      outcome,
      row: sheetRow.row,
      total,
    }
    records.invoices.push(invoice)
    records.notices.push(...noticesOf(invoice))
  }
  return records
}

/**
 * A column of whole crowns alone may be one whose format rounds, and what it hid is in no file. The
 * spreadsheet's own sums are then the only thing that tells.
 */
function findHiddenHellers(
  sheet: SheetName,
  rows: readonly SheetRow[],
  columns: readonly string[],
): Finding[] {
  let message =
    'no amount has hellers. If the column is formatted without them, give it two decimal places and export it again.'
  return columns
    .filter(
      (column) => rows.length > 0 && !rows.some(({ cells }) => /[.,]\d/.test(cells[column] ?? '')),
    )
    .map((column) => ({ column, message, sheet }))
}

function refuseNumber(reader: RowReader, number: string, taken: Set<string>): void {
  if (!NUMBER_PATTERN.test(number)) {
    reader.refuse('Číslo faktury', 'it does not have seven digits.')
    return
  }
  if (taken.has(number)) reader.refuse('Číslo faktury', 'a row above has the same one.')
  taken.add(number)
  if (reader.text('Variabilní symbol') !== number) {
    reader.refuse('Variabilní symbol', 'it is not the number of the invoice.')
  }
}

/** One file for two invoices would send the wrong document to one of the customers. */
function refuseFile(reader: RowReader, taken: Set<string>): void {
  let fileId = reader.text('ID souboru')
  if (fileId === '') return
  if (taken.has(fileId)) reader.refuse('ID souboru', 'a row above has the same one.')
  taken.add(fileId)
}

/**
 * The state with its day. The spreadsheet has no column for the day of a cancellation, but it takes
 * no change of a cancelled invoice, so the last change is the cancellation.
 */
function readOutcome(reader: RowReader): SheetOutcome | null {
  let state = reader.text('Stav')
  if (state !== 'Uhrazeno' && reader.text('Datum úhrady') !== '') {
    reader.refuse('Datum úhrady', 'the invoice is not marked as paid.')
  }
  /* The spreadsheet itself reads an empty state as unpaid. */
  if (state === '' || state === 'Neuhrazeno') return { kind: 'unpaid' }
  if (state === 'Uhrazeno') {
    let on = reader.day('Datum úhrady')
    return on === null ? null : { kind: 'paid', on }
  }
  if (state === 'Storno') {
    let on = reader.day('Naposledy upraveno')
    return on === null ? null : { kind: 'cancelled', on }
  }
  reader.refuse('Stav', 'it is none of Neuhrazeno, Uhrazeno and Storno.')
  return null
}

function noticesOf({ fileId, issueDate, number, row }: SheetInvoice): Finding[] {
  let notices: Finding[] = []
  if (fileId === '') {
    let message = 'there is no PDF, so the invoice will have none.'
    notices.push({ column: 'ID souboru', message, row, sheet: 'Faktury' })
  }
  if (issueDate.year !== Number(number.slice(0, 4))) {
    let message = 'its year is not the one in the number. Fakturace lists it by this day.'
    notices.push({ column: 'Datum vystavení', message, row, sheet: 'Faktury' })
  }
  return notices
}
