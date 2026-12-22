/**
 * The shape of an e-mail address, as every form of the app checks it. Under `public/`, so the
 * browser may load it, and free of anything it could not.
 */

export const MISSING_AT_MESSAGE = 'Doplňte do e-mailové adresy zavináč.'
export const INVALID_EMAIL_MESSAGE = 'Zadejte e-mail ve tvaru jan.novak@external.test.'

const MAX_EMAIL_LENGTH = 254

/** The script's own shape check: the Mailer refuses what this lets through anyway. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * What is wrong with the shape of an address that is filled in, `null` when nothing is. The length
 * is checked before the pattern, whose time grows with the square of it.
 */
export function emailShapeMessage(email: string): string | null {
  if (!email.includes('@')) return MISSING_AT_MESSAGE
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_SHAPE.test(email)) return INVALID_EMAIL_MESSAGE
  return null
}
