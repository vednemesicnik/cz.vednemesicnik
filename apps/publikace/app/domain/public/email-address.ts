import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'

/**
 * What every form of the app says of an e-mail address's shape. Under `public/`, so the browser
 * may load it, and free of anything it could not.
 */

export const MISSING_AT_MESSAGE = 'Doplňte do e-mailové adresy zavináč.'
export const INVALID_EMAIL_MESSAGE = 'Zadejte e-mail ve tvaru jan.novak@external.test.'

/** What is wrong with the shape of an address that is filled in, `null` when nothing is. */
export function emailShapeMessage(email: string): string | null {
  if (!email.includes('@')) return MISSING_AT_MESSAGE
  return isEmailShaped(email) ? null : INVALID_EMAIL_MESSAGE
}
