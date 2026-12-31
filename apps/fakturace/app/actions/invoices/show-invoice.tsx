import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { InvoiceDetailPage } from './detail/component.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { blockingIssue } from './issue-problems.ts'

export const showInvoice = createAction(routes.invoices.detail, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let [settings, customer, corrections] = await Promise.all([
      repository.getSettings(),
      invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
      repository.listCorrectionsFor([invoice.id]),
    ])
    let personNames = await repository.getPersonNames()

    return context.render(
      <InvoiceDetailPage
        corrections={corrections}
        customer={customer}
        downloadOnArrival={context.url.searchParams.get('download') === '1'}
        editor={context.auth.identity}
        invoice={invoice}
        missing={blockingIssue(invoice, customer, settings, context.auth.identity).map(
          (problem) => problem.message,
        )}
        personNames={personNames}
        today={today()}
      />,
    )
  },
})
