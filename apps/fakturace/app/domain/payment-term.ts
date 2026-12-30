import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * How many days an invoice may give to pay: the association's default and a customer's own. The
 * upper end keeps the due date a day the calendar has, which a mistyped number would not.
 */
const LONGEST_TERM = 365

export const PAYMENT_TERM_REFUSED = tied`Zadejte počet dní jako celé číslo od 1 do ${LONGEST_TERM}.`

/** The days a form sent, or null when they are no term. */
export function readPaymentTerm(value: string): number | null {
  if (!/^\d+$/.test(value)) return null
  let days = Number(value)
  return days >= 1 && days <= LONGEST_TERM ? days : null
}
