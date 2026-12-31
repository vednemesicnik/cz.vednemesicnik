import { pageNumberOf } from '@vednemesicnik/server-kit/page-number.ts'

import { routes } from '../routes.ts'

export const INVOICE_FILTERS = ['all', 'drafts', 'issued', 'unpaid'] as const

export type InvoiceFilter = (typeof INVOICE_FILTERS)[number]

/** What the list of invoices shows, kept in its address and in that of every dialog over it. */
export type InvoiceListView = {
  filter: InvoiceFilter
  /** From 1. */
  page: number
  query: string
  /** `null` where the address names none: the newest year with an invoice. */
  year: number | null
}

export function readInvoiceListView(search: URLSearchParams): InvoiceListView {
  let status = search.get('status')
  let year = search.get('year') ?? ''
  return {
    filter: INVOICE_FILTERS.find((known) => known === status) ?? 'all',
    /* What is no page opens the first one, as in the other apps' lists. */
    page: pageNumberOf(search.get('page')) ?? 1,
    query: (search.get('q') ?? '').replace(/\s+/g, ' ').trim(),
    year: /^\d{4}$/.test(year) ? Number(year) : null,
  }
}

/** The view as parameters of an address, without what the list shows anyway. */
export function invoiceListParameters({
  filter,
  page,
  query,
  year,
}: InvoiceListView): [name: string, value: string][] {
  let parameters: [string, string][] = []
  if (year !== null) parameters.push(['year', String(year)])
  if (filter !== 'all') parameters.push(['status', filter])
  if (query !== '') parameters.push(['q', query])
  if (page > 1) parameters.push(['page', String(page)])
  return parameters
}

export function invoiceListHref(view: InvoiceListView): string {
  let search = new URLSearchParams(invoiceListParameters(view))
  let index = routes.invoices.index.href()
  return search.size === 0 ? index : `${index}?${search}`
}
