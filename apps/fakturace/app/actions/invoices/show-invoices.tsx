import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { isSupplierReadyToInvoice } from '../../domain/invoice-form.ts'
import type { Invoice, PaidPeriod } from '../../domain/invoice.ts'
import {
  invoiceState,
  isOutstanding,
  organisationName,
  paidBetween,
  paidPeriod,
} from '../../domain/invoice.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { includesLoosely } from '../loose-search.ts'
import type { InvoiceListFilter, InvoiceListSummary } from './invoice-list.tsx'
import { InvoiceListPage } from './invoice-list.tsx'

function readFilter(value: string | null): InvoiceListFilter {
  return value === 'drafts' || value === 'issued' || value === 'unpaid' ? value : 'all'
}

/** Search covers what a person has in hand: a document's number, and whom it went to. */
function matchesQuery(invoice: Invoice, query: string): boolean {
  if (query === '') return true

  return (
    includesLoosely(invoice.number ?? '', query) || includesLoosely(invoice.customer.name, query)
  )
}

function matchesFilter(
  invoice: Invoice,
  filter: InvoiceListFilter,
  reference: Temporal.PlainDate,
): boolean {
  if (filter === 'drafts') return invoice.status === 'draft'
  if (filter === 'issued') return invoiceState(invoice, reference) === 'issued'
  if (filter === 'unpaid') return isOutstanding(invoice)
  return true
}

/**
 * The two figures above the table. Neither follows the filter or the search: they are the state
 * of the invoicing, and they must not move when someone types in the search box.
 *
 * They do not count the same thing. *Nezaplaceno* is the picked year's documents, still owed;
 * *Zaplaceno* is money, by the day it arrived and over the period `paidPeriod` names — so an
 * invoice listed below may be missing from it, and one it counts may be listed under another
 * year.
 */
function summarise(
  invoices: readonly Invoice[],
  paid: readonly Invoice[],
  period: PaidPeriod,
): InvoiceListSummary {
  let arrived = paidBetween(paid, period.from, period.to)
  let summary: InvoiceListSummary = {
    paidCount: arrived.count,
    paidMonth: period.month,
    paidTotal: arrived.total,
    unpaidCount: 0,
    unpaidTotal: 0,
  }

  for (let invoice of invoices) {
    if (!isOutstanding(invoice)) continue
    summary.unpaidCount += 1
    summary.unpaidTotal += invoice.total
  }

  return summary
}

export const showInvoices = createAction(routes.invoices.index, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let reference = today()

    let [years, settings] = await Promise.all([repository.listYears(), repository.getSettings()])

    // An unknown or missing ?year falls back to the newest year that has data
    // rather than 404ing — the year filter is a view preference, not a resource.
    let requested = Number(context.url.searchParams.get('year'))
    let year = years.includes(requested) ? requested : (years[0] ?? reference.year)

    let filter = readFilter(context.url.searchParams.get('status'))
    let query = (context.url.searchParams.get('q') ?? '').trim()

    let period = paidPeriod(year, reference)
    let [all, paid] = await Promise.all([
      repository.listInvoices(year),
      repository.listInvoicesPaidBetween(period.from, period.to),
    ])
    let invoices = all.filter(
      (invoice) => matchesFilter(invoice, filter, reference) && matchesQuery(invoice, query),
    )
    let corrections = await repository.listCorrectionsFor(invoices.map((invoice) => invoice.id))

    return context.render(
      <InvoiceListPage
        corrections={corrections}
        editor={context.auth.identity}
        filter={filter}
        invoices={invoices}
        isSupplierReady={isSupplierReadyToInvoice(settings)}
        orgName={organisationName(settings)}
        query={query}
        summary={summarise(all, paid, period)}
        today={reference}
        totalForYear={all.length}
        year={year}
        years={years}
      />,
    )
  },
})
