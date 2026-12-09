export { normalizeEmail } from '@vednemesicnik/server-kit/sign-in/access-address.ts'

/** The part after the last `@`, lower-cased, or `''` for a value without one. */
export function emailDomain(email: string): string {
  let at = email.lastIndexOf('@')
  return at === -1 ? '' : email.slice(at + 1).toLowerCase()
}
