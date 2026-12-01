/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/** `2026-12-01T08:12:00.000Z`: fixed width, which is what makes text order time order. */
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

const MONTHS = [
  'ledna',
  'února',
  'března',
  'dubna',
  'května',
  'června',
  'července',
  'srpna',
  'září',
  'října',
  'listopadu',
  'prosince',
]

/** `1. prosince 2026`, the day in Prague, as Settings dates an addition (`20f`). */
export function formatLongDate(instant: Temporal.Instant): string {
  let date = instant.toZonedDateTimeISO('Europe/Prague')
  return `${date.day}. ${MONTHS[date.month - 1]} ${date.year}`
}
