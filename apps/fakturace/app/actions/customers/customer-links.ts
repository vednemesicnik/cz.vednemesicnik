import type { InvoiceId } from '../../domain/invoice.ts'
import type { CustomerId } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'

/** The form of a new invoice, filled in for this customer. */
export function newInvoiceHref(customerId: CustomerId): string {
  return `${routes.invoices.new.href()}?${new URLSearchParams({ customer: customerId })}`
}

/** The page that writes a reminder of this invoice. */
export function reminderHref(invoiceId: InvoiceId): string {
  return `${routes.invoices.compose.href({ id: invoiceId })}?${new URLSearchParams({ kind: 'reminder' })}`
}
