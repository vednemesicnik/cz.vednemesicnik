import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { type InvoiceRepository, isRepositoryError } from '../../data/invoice-repository.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { flashDownload } from '../../middleware/waiting-download.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import { type AskedFrom, askedFrom, askedOnHref } from '../../ui/asked-from.ts'
import { printHref } from '../../ui/invoice-actions.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { type IssueLanding, readLanding, REMEMBER_FIELD } from './issue-landing.ts'
import { blockingIssue } from './issue-problems.ts'
import { performIssue } from './perform-issue.ts'
import { IssueDialog } from './questions/issue-dialog.tsx'
import { type DrawQuestion, leadBack, renderQuestion } from './questions/question-steps.ts'

/** What the draft lacks, and the dialog that says it or asks how to go on. */
async function issueQuestion(repository: InvoiceRepository, invoice: Invoice, reader: Editor) {
  let [settings, customer] = await Promise.all([
    repository.getSettings(),
    invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
  ])
  let missing = blockingIssue(invoice, customer, settings, reader)
  let draw: DrawQuestion = (from) => (
    <IssueDialog
      customerDelivery={customer?.delivery ?? null}
      from={from}
      invoice={invoice}
      missing={missing}
      reader={reader}
    />
  )
  return { customer, draw, missing }
}

export const askIssue = createAction(routes.invoices.askIssue, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()
    if (invoice.status !== 'draft') return leadBack(context, invoice)

    let { draw } = await issueQuestion(repository, invoice, context.auth.identity)
    return renderQuestion(context, invoice, draw)
  },
})

/** Gives the invoice its number and its PDF, and leads on to what was chosen. */
export const issueInvoice = createAction(routes.invoices.issue, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let { customer, draw, missing } = await issueQuestion(
      repository,
      invoice,
      context.auth.identity,
    )
    if (missing.length > 0) return renderQuestion(context, invoice, draw, { status: 422 })

    let landing = readLanding(context.formData)
    try {
      await performIssue({
        customer,
        identity: context.auth.identity,
        invoice,
        isPrinted: landing === 'print',
        pdf: context.get(Documents),
        remembers: context.formData.get(REMEMBER_FIELD) !== null,
        repository,
        signatures: context.get(Signatures),
      })
    } catch (error) {
      if (!isRepositoryError(error)) throw error
      flashToast(context, { message: error.message, tone: 'error' })
      /* The invoice may have its number and lack the PDF only, which its own page shows. */
      return redirect(routes.invoices.detail.href({ id: invoice.id }), 303)
    }
    if (landing === 'pdf') {
      flashDownload(context, routes.invoices.document.href({ id: invoice.id }))
    }
    return redirect(landingHref(landing, invoice, askedFrom(context.url)), 303)
  },
})

/**
 * Where the chosen way ends: at the e-mail, which is written and sent there, at the print of the
 * document, or back on the list it was issued from. The form and the preview of a draft are done
 * with, so they lead to the invoice's page.
 */
function landingHref(landing: IssueLanding, invoice: Invoice, from: AskedFrom): string {
  let { id } = invoice
  let detail = routes.invoices.detail.href({ id })
  switch (landing) {
    case 'pdf':
    case 'plain':
      return from.page === 'list' || from.page === 'customer' ? askedOnHref(invoice, from) : detail
    case 'print':
      return printHref(id)
    case 'send':
      return routes.invoices.compose.href({ id })
  }
}
