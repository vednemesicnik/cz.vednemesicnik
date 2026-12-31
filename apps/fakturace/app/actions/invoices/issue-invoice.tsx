import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import { InvoiceDetailPage } from './detail/component.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { chosenLanding, remembersDelivery } from './issue-answer.ts'
import { blockingIssue } from './issue-problems.ts'
import { performIssue } from './perform-issue.ts'

/**
 * Spends the number and starts the payment term.
 *
 * The completeness check lives here rather than in the repository because it is
 * about the *customer record*, not the invoice: the design blocks issuing
 * against a half-filled customer, and the fix is on their card, not this form.
 */
export const issueInvoice = createAction(routes.invoices.issue, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let [settings, customer] = await Promise.all([
      repository.getSettings(),
      invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
    ])

    /*
     * `9g`: *"aplikace pak neblokuje ovladač předem, ale odmítne akci — a odmítnutí se
     * kreslí jako banner na překreslené obrazovce s rozdělanou prací."* So the refusal is
     * this doklad again with its band, not the problem page: the page is what
     * `catchProblems` is for, and its own docblock calls it the floor rather than the goal.
     *
     * The store refuses on the same rules regardless (`assertIssuable`), which is what
     * keeps the scheduler and any other caller from walking past this screen's answer.
     */
    let missing = blockingIssue(invoice, customer, settings, context.auth.identity)
    if (missing.length > 0) {
      return context.render(
        <InvoiceDetailPage
          corrections={[]}
          customer={customer}
          editor={context.auth.identity}
          invoice={invoice}
          missing={missing.map((problem) => problem.message)}
          personNames={await repository.getPersonNames()}
          today={today()}
        />,
        { status: 422 },
      )
    }

    return await performIssue({
      customer,
      identity: context.auth.identity,
      invoice,
      landing: chosenLanding(context.formData),
      pdf: context.get(Documents),
      remembers: remembersDelivery(context.formData),
      repository,
      signatures: context.get(Signatures),
    })
  },
})
