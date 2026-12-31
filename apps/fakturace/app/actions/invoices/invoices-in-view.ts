import type { Invoice, PaidPeriod } from '../../domain/invoice.ts'
import {
  amountOutstanding,
  invoiceState,
  isOutstanding,
  paidBetween,
} from '../../domain/invoice.ts'
import type { Hellers } from '../../domain/public/money.ts'
import type { InvoiceFilter, InvoiceListView } from '../../ui/invoice-list-address.ts'
import { includesLoosely } from '../loose-search.ts'

/** As long as a page of the other apps' lists. */
export const INVOICES_PER_PAGE = 20

export type InvoiceListSummary = {
  paidCount: number
  /** The month _Zaplaceno_ covers, or `null` when it covers the whole year. */
  paidMonth: number | null
  paidTotal: Hellers
  unpaidCount: number
  unpaidTotal: Hellers
}

function isInFilter(
  invoice: Invoice,
  filter: InvoiceFilter,
  reference: Temporal.PlainDate,
): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'drafts':
      return invoice.status === 'draft'
    case 'issued':
      return invoiceState(invoice, reference) === 'issued'
    case 'unpaid':
      return isOutstanding(invoice)
  }
}

function isFound(invoice: Invoice, query: string): boolean {
  return (
    query === '' ||
    includesLoosely(invoice.number ?? '', query) ||
    includesLoosely(invoice.customer.name, query)
  )
}

/** The invoices of one view, in the order they came, on every page of it. */
export function invoicesInView(
  invoices: readonly Invoice[],
  { filter, query }: Pick<InvoiceListView, 'filter' | 'query'>,
  reference: Temporal.PlainDate,
): Invoice[] {
  return invoices.filter(
    (invoice) => isInFilter(invoice, filter, reference) && isFound(invoice, query),
  )
}

/**
 * The two figures above the list, which stay put when it is filtered or searched. _Nezaplaceno_ is
 * what is owed on the year's invoices; _Zaplaceno_ is money by the day it came, so it may count an
 * invoice listed under another year.
 */
export function summariseInvoices(
  invoices: readonly Invoice[],
  paid: readonly Invoice[],
  period: PaidPeriod,
): InvoiceListSummary {
  let arrived = paidBetween(paid, period.from, period.to)
  let unpaid = invoices.filter(isOutstanding)
  return {
    paidCount: arrived.count,
    paidMonth: period.month,
    paidTotal: arrived.total,
    unpaidCount: unpaid.length,
    unpaidTotal: unpaid.reduce((total, invoice) => total + amountOutstanding(invoice), 0),
  }
}
