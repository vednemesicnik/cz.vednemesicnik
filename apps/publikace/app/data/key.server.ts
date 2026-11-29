import { createId, isCuid } from '@paralleldrive/cuid2'

/**
 * The length of every key: `createId()`'s default, and the length
 * `20261211120000_cuid_row_ids` gives the rows that were there before it.
 */
const KEY_LENGTH = 24

/**
 * A new random key, a CUID: a row's ID, a form key, a run key, a Drive tag, a multipart
 * boundary. Every key the app makes comes from here.
 */
export function newKey(): string {
  return createId()
}

/** Whether a value from an address, a form, a cookie or a payload has the shape of a key. */
export function isKey(value: unknown): value is string {
  return (
    typeof value === 'string' && isCuid(value, { minLength: KEY_LENGTH, maxLength: KEY_LENGTH })
  )
}

/** Whether a value a page sent can be its form key: a key, as `newKey()` makes it. */
export function isFormKey(value: unknown): value is string {
  return isKey(value)
}
