import { type CustomerSummary, hasIco } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'
import { includesLoosely } from '../loose-search.ts'

export const CUSTOMER_FILTERS = ['all', 'owing', 'with-ico', 'without-ico'] as const

export type CustomerFilter = (typeof CUSTOMER_FILTERS)[number]

/** Which customers the list shows, as its address says it. */
export type CustomerListView = { filter: CustomerFilter; query: string }

export function readListView(search: URLSearchParams): CustomerListView {
  let filter = search.get('filter')
  return {
    filter: CUSTOMER_FILTERS.find((known) => known === filter) ?? 'all',
    query: (search.get('q') ?? '').trim(),
  }
}

/** The list's address, without what it shows anyway. */
export function listHref({ filter, query }: CustomerListView): string {
  let search = new URLSearchParams()
  if (filter !== 'all') search.set('filter', filter)
  if (query !== '') search.set('q', query)

  let index = routes.customers.index.href()
  return search.size === 0 ? index : `${index}?${search}`
}

function isInFilter(summary: CustomerSummary, filter: CustomerFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'owing':
      return summary.outstanding > 0
    case 'with-ico':
      return hasIco(summary.customer)
    case 'without-ico':
      return !hasIco(summary.customer)
  }
}

function isFound({ customer }: CustomerSummary, query: string): boolean {
  return (
    query === '' ||
    [customer.name, customer.identificationNumber, customer.email].some((text) =>
      includesLoosely(text, query),
    )
  )
}

/** The customers of one view, in the order they came. */
export function customersInView(
  summaries: readonly CustomerSummary[],
  { filter, query }: CustomerListView,
): CustomerSummary[] {
  return summaries.filter((summary) => isInFilter(summary, filter) && isFound(summary, query))
}
