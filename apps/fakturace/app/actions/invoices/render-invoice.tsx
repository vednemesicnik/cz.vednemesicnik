import type { RemixNode } from 'remix/component'

import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { type PageContext, repositoryOf } from '../page-context.ts'
import { InvoiceDetailPage } from './detail/component.tsx'
import { blockingIssue } from './issue-problems.ts'

/** Draws the invoice's own page, with the dialog asked for on it. */
export async function renderInvoice(
  context: PageContext,
  invoice: Invoice,
  { dialog, status = 200 }: { dialog?: RemixNode; status?: number } = {},
): Promise<Response> {
  let repository = repositoryOf(context)
  let [settings, customer, corrections, personNames] = await Promise.all([
    repository.getSettings(),
    invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
    repository.listCorrectionsFor([invoice.id]),
    repository.getPersonNames(),
  ])
  let missing = blockingIssue(invoice, customer, settings, context.auth.identity)

  return context.render(
    <InvoiceDetailPage
      corrections={corrections}
      customer={customer}
      dialog={dialog}
      downloadOnArrival={dialog === undefined && context.url.searchParams.get('download') === '1'}
      editor={context.auth.identity}
      invoice={invoice}
      missing={missing.map((problem) => problem.message)}
      personNames={personNames}
      today={today()}
    />,
    { status },
  )
}
