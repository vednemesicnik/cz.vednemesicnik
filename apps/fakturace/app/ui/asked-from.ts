import type { Invoice } from '../domain/invoice.ts'
import { routes } from '../routes.ts'
import {
  type InvoiceListView,
  invoiceListHref,
  invoiceListParameters,
  readInvoiceListView,
} from './invoice-list-address.ts'

/**
 * The page a question about an invoice was asked on, which it stands over and leads back to. The
 * question's address says it: `?from=list&year=2026&status=unpaid` for the list as it was,
 * `?from=customer`, `?from=edit`, `?from=preview`, and nothing for the invoice's own page. Its form
 * is sent to the same address, so a refused answer stands over the same page.
 */
export type AskedFrom =
  | { page: 'customer' | 'detail' | 'edit' | 'preview' }
  | { page: 'list'; view: InvoiceListView }

const FROM_PARAMETER = 'from'

export function askedFrom({ searchParams }: URL): AskedFrom {
  let from = searchParams.get(FROM_PARAMETER)
  if (from === 'list') return { page: 'list', view: readInvoiceListView(searchParams) }
  if (from === 'customer' || from === 'edit' || from === 'preview') return { page: from }
  return { page: 'detail' }
}

/** The address of an act on an invoice, asked for on a page. */
export function hrefFrom(href: string, from: AskedFrom): string {
  if (from.page === 'detail') return href
  let search = new URLSearchParams([
    [FROM_PARAMETER, from.page],
    ...(from.page === 'list' ? invoiceListParameters(from.view) : []),
  ])
  return `${href}?${search}`
}

/** The page the question was asked on. An invoice whose customer is in no record has no page of theirs. */
export function askedOnHref(
  { customerId, id }: Pick<Invoice, 'customerId' | 'id'>,
  from: AskedFrom,
): string {
  switch (from.page) {
    case 'customer':
      return customerId === null
        ? routes.invoices.detail.href({ id })
        : routes.customers.detail.href({ id: customerId })
    case 'detail':
      return routes.invoices.detail.href({ id })
    case 'edit':
      return routes.invoices.edit.href({ id })
    case 'list':
      return invoiceListHref(from.view)
    case 'preview':
      return routes.invoices.preview.href({ id })
  }
}
