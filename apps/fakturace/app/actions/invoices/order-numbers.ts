import type { InvoiceRepository } from '../../data/invoice-repository.ts'

/**
 * The orders this customer has already been billed under, newest first.
 *
 * Their running rules first — those are the live agreements — then whatever appeared on
 * recent invoices, which catches the one-off orders no rule knows about. It is a list to
 * pick from, not a guess: nothing here gets prefilled.
 */
export async function orderNumbersFor(
  repository: InvoiceRepository,
  customerId: string,
): Promise<string[]> {
  if (customerId === '') return []

  let [plans, invoices] = await Promise.all([
    repository.listCustomerRecurrencePlans(customerId),
    repository.listInvoicesForCustomer(customerId),
  ])

  let numbers = [
    ...plans.filter((plan) => plan.ended === null).map((plan) => plan.orderNumber),
    ...invoices.map((invoice) => invoice.orderNumber),
  ]

  return [...new Set(numbers.filter((number) => number !== ''))]
}
