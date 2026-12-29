import type { Invoice } from '../../app/domain/invoice.ts'
import { type Hellers, formatAmount } from '../../app/domain/public/money.ts'
import type { SheetInvoice, SheetOutcome } from './invoice-records.ts'

/** How many invoices of a year are in a state, and their sum. */
export type InvoiceTotal = {
  count: number
  state: SheetOutcome['kind']
  sum: Hellers
  /** Of the day of issue, by which the app divides its lists. */
  year: number
}

const STATE_NAMES: Record<SheetOutcome['kind'], string> = {
  cancelled: 'Storno',
  paid: 'Uhrazeno',
  unpaid: 'Neuhrazeno',
}

/** The totals of the spreadsheet's invoices, by year and state. */
export function sheetTotals(invoices: readonly SheetInvoice[]): InvoiceTotal[] {
  return sumUp(
    invoices.map(({ issueDate, outcome, total }) => ({
      state: outcome.kind,
      sum: total,
      year: issueDate.year,
    })),
  )
}

/** The same of invoices the app has, in the states the spreadsheet knows. */
export function storedTotals(invoices: readonly Invoice[]): InvoiceTotal[] {
  return sumUp(
    invoices.map(({ issueDate, payments, status, total }) => ({
      state: status === 'cancelled' ? 'cancelled' : payments.length > 0 ? 'paid' : 'unpaid',
      sum: total,
      year: issueDate.year,
    })),
  )
}

function sumUp(entries: readonly Omit<InvoiceTotal, 'count'>[]): InvoiceTotal[] {
  let totals = Map.groupBy(entries, ({ state, year }) => `${year} ${STATE_NAMES[state]}`)
  return [...totals]
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([, group]) => ({
      ...group[0]!,
      count: group.length,
      sum: group.reduce((sum, entry) => sum + entry.sum, 0),
    }))
}

/** The totals as the lines of a table. */
export function describeTotals(totals: readonly InvoiceTotal[]): string[] {
  return totals.map(({ count, state, sum, year }) => {
    let amount = formatAmount(sum).padStart(16)
    return `${year}  ${STATE_NAMES[state].padEnd(10)}  ${String(count).padStart(5)}  ${amount} Kč`
  })
}

export function areSameTotals(
  left: readonly InvoiceTotal[],
  right: readonly InvoiceTotal[],
): boolean {
  let [first, second] = [describeTotals(left), describeTotals(right)]
  return first.length === second.length && first.every((line, index) => line === second[index])
}
