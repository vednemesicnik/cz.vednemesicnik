/**
 * Google's answers read strictly: anything not in the expected shape throws, so that a broken or
 * shortened answer is never taken for an empty one.
 */

export type Json = Record<string, unknown>

export function record(value: unknown): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('expected an object')
  }
  return value as Json
}

/** A list Google leaves out when it is empty. */
export function list(value: unknown): Json[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new TypeError('expected a list')
  return value.map(record)
}

export function text(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('expected a text')
  return value
}

export function instant(value: unknown): Temporal.Instant {
  return Temporal.Instant.from(text(value))
}

/** Google leaves out a number whose value is 0, so an absent one is 0. */
export function number(value: unknown): number {
  if (value === undefined) return 0
  if (typeof value !== 'number') throw new TypeError('expected a number')
  return value
}
