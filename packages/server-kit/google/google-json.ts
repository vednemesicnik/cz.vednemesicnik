/* Reading what Google answered, which nothing but a look at each field makes sure of. */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The records of a list in an answer; anything else in it is left out. */
export function recordsIn(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

/** A field that should be a record, or an empty one. */
export function recordIn(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

/** A field that should be a text with something in it, or `null`. */
export function textIn(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}
