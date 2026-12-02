/** An address as the app stores and compares it: trimmed and lower-cased. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** The part after the last `@`, lower-cased, or `''` for a value without one. */
export function emailDomain(email: string): string {
  let at = email.lastIndexOf('@')
  return at === -1 ? '' : email.slice(at + 1).toLowerCase()
}
