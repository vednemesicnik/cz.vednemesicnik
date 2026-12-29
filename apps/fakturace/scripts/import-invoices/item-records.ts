import type { InvoiceItem } from '../../app/domain/invoice.ts'
import { lineTotal } from '../../app/domain/public/money.ts'
import type { Finding } from './finding.ts'
import { createRowReader, type SheetRow } from './sheet-table.ts'

/** The lines of the invoices by their numbers, `null` for one with a line that cannot be read. */
export type ItemRecords = {
  itemsOf: ReadonlyMap<string, InvoiceItem[] | null>
  notices: Finding[]
  problems: Finding[]
}

/** Reads `Položky`. The lines are numbered anew from 1, in the order of `Pořadí`. */
export function readItemRecords(
  rows: readonly SheetRow[],
  numbers: ReadonlySet<string>,
): ItemRecords {
  let notices: Finding[] = []
  let problems: Finding[] = []
  let itemsOf = new Map<string, InvoiceItem[] | null>()

  for (let sheetRow of rows) {
    let reader = createRowReader('Položky', sheetRow, problems)
    let number = reader.text('Číslo faktury')
    if (!numbers.has(number)) {
      reader.refuse('Číslo faktury', 'the list Faktury has no such invoice.')
      continue
    }
    let item = readItem(sheetRow, notices, problems)
    let known = itemsOf.get(number)
    itemsOf.set(number, item === null || known === null ? null : [...(known ?? []), item])
  }

  for (let items of itemsOf.values()) {
    items?.sort((left, right) => left.position - right.position)
    for (let [index, item] of (items ?? []).entries()) item.position = index + 1
  }
  return { itemsOf, notices, problems }
}

function readItem(sheetRow: SheetRow, notices: Finding[], problems: Finding[]): InvoiceItem | null {
  let reader = createRowReader('Položky', sheetRow, problems)
  let position = reader.quantity('Pořadí')
  let quantity = reader.quantity('Množství')
  let unitPrice = reader.amount('Cena za jednotku')
  let total = reader.amount('Celkem')
  if (position === null || quantity === null || unitPrice === null || total === null) return null

  let difference = Math.abs(lineTotal(quantity, unitPrice) - total)
  if (difference > toleranceOf(quantity, unitPrice)) {
    reader.refuse(
      'Celkem',
      'it is not the quantity times the price. Show the price whole, and write the quantity whole if it was rounded.',
    )
    return null
  }
  if (difference > ROUNDING) {
    let message = 'it is the quantity times the price only roughly, as with a rounded quantity.'
    notices.push({ column: 'Celkem', message, row: sheetRow.row, sheet: 'Položky' })
  }
  return {
    description: reader.text('Popis'),
    position,
    quantity,
    total,
    unit: reader.text('Jednotka'),
    unitPrice,
  }
}

/** One heller, by which two ways of rounding the same line may differ. */
const ROUNDING = 1

/**
 * How far a line may be from its quantity times its price. The spreadsheet counted it from the
 * quantity somebody typed and kept the quantity rounded to hundredths, so a line with a quantity of
 * two decimal places may differ by half a hundredth of the price. Anything else is a cell whose
 * format hides some of its digits.
 */
function toleranceOf(quantity: number, unitPrice: number): number {
  let isMaybeRounded = Math.round(quantity * 100) % 10 !== 0
  return isMaybeRounded ? Math.ceil(unitPrice * 0.005) + ROUNDING : ROUNDING
}
