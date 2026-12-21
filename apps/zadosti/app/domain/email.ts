export { normalizeEmail } from '@vednemesicnik/server-kit/sign-in/access-address.ts'

/* The longest address a mail server accepts in a path (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254

/** Whether a value has an address's shape; only the code proves that it is somebody's. */
export function isEmailAddress(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}

/** The part after the last `@`, lower-cased, or `''` for a value without one. */
export function emailDomain(email: string): string {
  let at = email.lastIndexOf('@')
  return at === -1 ? '' : email.slice(at + 1).toLowerCase()
}
