/**
 * Instants as the Remix apps' databases, sessions and cookies keep them: a UTC instant with
 * milliseconds, always the same length, so text order is time order.
 */

/** `2026-11-17T08:12:00.000Z`. */
export function stamp(instant: Temporal.Instant): string {
  return instant.toString({ smallestUnit: 'millisecond' })
}

/** Reads a stamp back, or `null` for text that is not one. */
export function parseStamp(value: unknown): Temporal.Instant | null {
  if (typeof value !== 'string') return null
  try {
    return Temporal.Instant.from(value)
  } catch {
    return null
  }
}
