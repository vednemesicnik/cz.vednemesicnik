import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import type { Customer } from '../../domain/customer.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'

/** A customer with everything that is theirs. */
export type CustomerRecord = {
  customer: Customer
  /** The newest first. */
  invoices: Invoice[]
  /** The standing orders, the ended ones included. */
  plans: RecurrencePlan[]
}

export async function readCustomerRecord(
  repository: InvoiceRepository,
  id: string,
): Promise<CustomerRecord | null> {
  let customer = await repository.getCustomer(id)
  if (customer === null) return null

  let [invoices, plans] = await Promise.all([
    repository.listInvoicesForCustomer(id),
    repository.listCustomerRecurrencePlans(id),
  ])
  return { customer, invoices, plans }
}
