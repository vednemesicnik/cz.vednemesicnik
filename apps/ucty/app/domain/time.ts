import { atClock } from '@vednemesicnik/ui/public/typography.ts'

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

/* The association's clock, whatever the server's. */
const TIME_ZONE = 'Europe/Prague'

/** `21:40`, as the screens write a time (copy-context § Formáty). */
export function clockTime(instant: Temporal.Instant): string {
  let time = instant.toZonedDateTimeISO(TIME_ZONE)
  return `${time.hour}:${String(time.minute).padStart(2, '0')}`
}

/** `ve 14:38`, `v 9:12`: the time with its preposition, as Publikace writes it (`atClock`). */
export function atTime(instant: Temporal.Instant): string {
  return atClock(instant.toZonedDateTimeISO(TIME_ZONE).hour, clockTime(instant))
}

/** `2026-11-23`, the day on the association's clock, as the status API answers it (`30b`). */
export function pragueDate(instant: Temporal.Instant): string {
  return instant.toZonedDateTimeISO(TIME_ZONE).toPlainDate().toString()
}

/** `23. 11. 2026`, as the screens write a date; a month is never a word (copy-context § Formáty). */
export function calendarDate(instant: Temporal.Instant): string {
  let date = instant.toZonedDateTimeISO(TIME_ZONE)
  return `${date.day}. ${date.month}. ${date.year}`
}
