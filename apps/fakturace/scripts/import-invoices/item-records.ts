import type { InvoiceItem } from '../../app/domain/invoice.ts'
import { lineTotal } from '../../app/domain/public/money.ts'
import type { Finding } from './finding.ts'
import { createRowReader, type SheetRow } from './sheet-table.ts'

/** The lines of the invoices by their numbers, `null` for one with a line that cannot be read. */
export type ItemRecords = {
  itemsOf: ReadonlyMap<string, InvoiceItem[] | null>
  problems: Finding[]
}

/** Reads `Položky`. The lines are numbered anew from 1, in the order of `Pořadí`. */
export function readItemRecords(
  rows: readonly SheetRow[],
  numbers: ReadonlySet<string>,
): ItemRecords {
  let problems: Finding[] = []
  let itemsOf = new Map<string, InvoiceItem[] | null>()

  for (let sheetRow of rows) {
    let reader = createRowReader('Položky', sheetRow, problems)
    let number = reader.text('Číslo faktury')
    if (!numbers.has(number)) {
      reader.refuse('Číslo faktury', 'the list Faktury has no such invoice.')
      continue
    }
    let item = readItem(sheetRow, problems)
    let known = itemsOf.get(number)
    itemsOf.set(number, item === null || known === null ? null : [...(known ?? []), item])
  }

  for (let items of itemsOf.values()) {
    items?.sort((left, right) => left.position - right.position)
    for (let [index, item] of (items ?? []).entries()) item.position = index + 1
  }
  return { itemsOf, problems }
}

function readItem(sheetRow: SheetRow, problems: Finding[]): InvoiceItem | null {
  let reader = createRowReader('Položky', sheetRow, problems)
  let position = reader.quantity('Pořadí')
  let quantity = reader.quantity('Množství')
  let unitPrice = reader.amount('Cena za jednotku')
  let total = reader.amount('Celkem')
  if (position === null || quantity === null || unitPrice === null || total === null) return null

  if (Math.abs(lineTotal(quantity, unitPrice) - total) > toleranceOf(unitPrice)) {
    reader.refuse('Celkem', 'it is not the quantity times the price. Are both shown whole?')
    return null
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

/**
 * How far a line may be from its quantity times its price. The spreadsheet counted it from the
 * quantity somebody typed and kept the quantity rounded to hundredths, so a line may differ by half
 * a hundredth of the price. More than that is a cell whose format hides some of its digits.
 */
function toleranceOf(unitPrice: number): number {
  return Math.ceil(unitPrice * 0.005) + 1
}
