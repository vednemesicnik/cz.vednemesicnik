import type { CustomerDelivery } from '../../domain/customer.ts'
import type { InvoiceDelivery } from '../../domain/invoice.ts'

/** Where issuing leads, in the order `5d` offers it. The accounting act is the same in all four. */
export const ISSUE_LANDINGS = ['send', 'print', 'pdf', 'plain'] as const

export type IssueLanding = (typeof ISSUE_LANDINGS)[number]

export const LANDING_FIELD = 'landing'
export const REMEMBER_FIELD = 'remember'

/** The chosen way on. Without one the invoice is issued and nothing more. */
export function readLanding(formData: FormData): IssueLanding {
  let chosen = formData.get(LANDING_FIELD)
  return ISSUE_LANDINGS.find((landing) => landing === chosen) ?? 'plain'
}

/** The way on chosen in advance, by how the invoice is delivered. */
export function usualLanding(delivery: InvoiceDelivery): IssueLanding {
  return delivery === 'email' ? 'send' : 'print'
}

/**
 * Whether the customer's record can take over that this invoice goes by e-mail. Paper is never
 * offered: the record tells a delivery by hand from one by post, and the invoice does not.
 */
export function offersRemember(
  delivery: InvoiceDelivery,
  customerDelivery: CustomerDelivery | null,
): boolean {
  return delivery === 'email' && customerDelivery !== null && customerDelivery !== 'email'
}
