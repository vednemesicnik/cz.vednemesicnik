/*
 * The shape of an e-mail address, as every app's forms check it. Here rather than in the server
 * kit, since a picker checks it in the browser too.
 */

/** The longest address a mail server accepts in a path (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254

/**
 * Whether the text has the shape of an address: one `@`, something before it, a dot after it, no
 * whitespace and at most 254 characters. Deliberately loose: it stops a typo that could never be
 * an address, not one that belongs to nobody. The length is checked first, so that the pattern
 * only ever reads a short text.
 */
export function isEmailShaped(value: string): boolean {
  return value.length <= EMAIL_MAX_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}
