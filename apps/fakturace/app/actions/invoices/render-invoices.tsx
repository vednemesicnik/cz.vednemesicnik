import { listPage } from '@vednemesicnik/server-kit/list-pages.ts'
import type { RemixNode } from 'remix/component'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { today } from '../../domain/dates.ts'
import { isSupplierReadyToInvoice } from '../../domain/invoice-form.ts'
import { type Invoice, paidPeriod } from '../../domain/invoice.ts'
import type { InvoiceListView } from '../../ui/invoice-list-address.ts'
import { type PageContext, repositoryOf } from '../page-context.ts'
import { InvoiceListPage, type ShownInvoiceListView } from './invoice-list.tsx'
import { INVOICES_PER_PAGE, invoicesInView, summariseInvoices } from './invoices-in-view.ts'
import type { FoundElsewhere } from './no-invoices-listed.tsx'

/**
 * Where a search that found nothing finds something after all: among all the invoices of the same
 * year, or in the closest year that has some.
 */
async function findElsewhere(
  repository: InvoiceRepository,
  { filter, query, year }: ShownInvoiceListView,
  { listed, years }: { listed: readonly Invoice[]; years: readonly number[] },
): Promise<FoundElsewhere | null> {
  if (query === '') return null
  let count = (invoices: readonly Invoice[]) =>
    invoicesInView(invoices, { filter: 'all', query }, today()).length

  let inYear = filter === 'all' ? 0 : count(listed)
  if (inYear > 0) return { count: inYear, year }

  let others = years
    .filter((other) => other !== year)
    .toSorted((one, other) => Math.abs(one - year) - Math.abs(other - year))
  for (let other of others) {
    let inOther = count(await repository.listInvoices(other))
    if (inOther > 0) return { count: inOther, year: other }
  }
  return null
}

/**
 * Draws the list of invoices, with the dialog asked for on it. An address with no year of ours shows
 * the newest one that has an invoice, and a page past the last one shows the last.
 */
export async function renderInvoices(
  context: PageContext,
  view: InvoiceListView,
  { dialog, picked, status = 200 }: InvoicesDialog = {},
): Promise<Response> {
  let repository = repositoryOf(context)
  let reference = today()
  let [years, settings] = await Promise.all([repository.listYears(), repository.getSettings()])
  let year = years.find((known) => known === view.year) ?? years[0] ?? reference.year

  let period = paidPeriod(year, reference)
  let [listed, paid] = await Promise.all([
    repository.listInvoices(year),
    repository.listInvoicesPaidBetween(period.from, period.to),
  ])
  let found = invoicesInView(listed, view, reference)
  let elsewhere =
    found.length === 0
      ? await findElsewhere(repository, { ...view, year }, { listed, years })
      : null
  let { page, pages, shown } = listPage(found, view.page, INVOICES_PER_PAGE)

  return context.render(
    <InvoiceListPage
      corrections={await repository.listCorrectionsFor(shown.map((invoice) => invoice.id))}
      dialog={dialog}
      editor={context.auth.identity}
      elsewhere={elsewhere}
      foundCount={found.length}
      invoices={shown}
      isSupplierReady={isSupplierReadyToInvoice(settings)}
      pages={pages}
      picked={picked}
      summary={summariseInvoices(listed, paid, period)}
      today={reference}
      view={{ ...view, page, year }}
      years={years}
    />,
    { status },
  )
}

export type InvoicesDialog = {
  dialog?: RemixNode
  /** The invoices picked in the list the dialog asks about. */
  picked?: readonly string[]
  status?: number
}
