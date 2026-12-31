import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import type { SignatureStore } from '../../data/signatures.server.ts'
import { type Customer, toCustomerDraft } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { type Actor, authorOf } from '../../domain/person.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import { fileInvoiceDocument } from './document-filing.ts'
import { renderInvoiceDocumentHtml } from './invoice-document.server.tsx'
import { offersRemember } from './issue-landing.ts'

export type IssueOptions = {
  customer: Customer | null
  identity: Actor
  invoice: Invoice
  /** The document goes to the print dialog, the one moment the app knows paper was asked for. */
  isPrinted: boolean
  pdf: InvoicePdf
  /** The customer's record takes over the invoice's delivery. */
  remembers: boolean
  repository: InvoiceRepository
  signatures: SignatureStore
}

/**
 * The accounting act: the number, then the PDF, which is named after it. A converter that is down
 * leaves an invoice that is issued and has no document yet, and the error says so.
 */
export async function performIssue({
  customer,
  identity,
  invoice,
  isPrinted,
  pdf,
  remembers,
  repository,
  signatures,
}: IssueOptions): Promise<void> {
  let by = authorOf(identity)
  let issued = await repository.issueInvoice(invoice.id, identity)

  if (remembers && customer !== null && offersRemember(issued.delivery, customer.delivery)) {
    await repository.updateCustomer(
      customer.id,
      { ...toCustomerDraft(customer), delivery: 'email' },
      by,
    )
  }

  let filed = await fileInvoiceDocument({
    by,
    invoice: issued,
    pdf,
    renderHtml: (printed) => renderInvoiceDocumentHtml(printed, signatures),
  })
  await repository.recordDocumentVersion(issued.id, filed, by)
  if (isPrinted) await repository.recordPrinted(issued.id, today())
}
