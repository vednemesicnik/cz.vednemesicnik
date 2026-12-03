import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

/**
 * The code that proves a contact address (`10b`, `11a`; security § The code): eight characters
 * from an alphabet without look-alikes, drawn from a CSPRNG, stored only as its SHA-256.
 */

/* No 0 and O, no 1, I and L: a code copied by hand from a phone has nothing to mistake. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export const CODE_LENGTH = 8

/** How long a code is valid from the moment it is made. */
export const CODE_LIFETIME = Temporal.Duration.from({ minutes: 15 })

/** Wrong codes before the code stops counting and a new one is needed. */
export const CODE_ATTEMPTS = 5

/** A fresh code. */
export function newCode(): string {
  let code = ''
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  }
  return code
}

/** What the database keeps of a code, or of a cookie's token: SHA-256 as hex. */
export function hashSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/**
 * The code as typed, as it is compared: upper-cased, without the spaces and hyphens a person
 * adds when they copy it in parts.
 */
export function normalizeCodeInput(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, '')
}

/** Whether a typed code matches a stored hash, compared in constant time. */
export function codeMatches(typed: string, storedHash: string): boolean {
  let typedHash = Buffer.from(hashSecret(normalizeCodeInput(typed)), 'hex')
  let stored = Buffer.from(storedHash, 'hex')
  return typedHash.length === stored.length && timingSafeEqual(typedHash, stored)
}
