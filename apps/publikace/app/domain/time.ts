/**
 * Instants as the database keeps them, and as the screens say them.
 *
 * Every time the app writes is a UTC instant with milliseconds, always the same length, so the
 * database can compare them as text. Every time a person reads is Prague time.
 */

import {
  atTime,
  clockTime,
  formatDate,
  formatDay,
  formatDayMonth,
  formatPlainDate,
  inPrague,
  pragueYear,
} from '@vednemesicnik/server-kit/prague-time.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

/* The times and dates every Remix app's screens write alike: the kit's. */
export { atTime, clockTime, formatDate, formatDay, formatDayMonth, formatPlainDate, pragueYear }

export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/** The later of two times, or the one there is. */
export function laterOf(one: Temporal.Instant, other: Temporal.Instant | null): Temporal.Instant
export function laterOf(
  one: Temporal.Instant | null,
  other: Temporal.Instant | null,
): Temporal.Instant | null
export function laterOf(
  one: Temporal.Instant | null,
  other: Temporal.Instant | null,
): Temporal.Instant | null {
  if (one === null) return other
  if (other === null) return one
  return Temporal.Instant.compare(one, other) >= 0 ? one : other
}

/* `2026-11-17T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { optionalInstant, parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/*
 * The hours and the days before which _z_ reads as _ze_: a convention of Publikace, as `atTime`'s
 * hours are (copy `9gje14lt`).
 */
const FROM_ZE_HOURS: readonly number[] = [2, 3, 4, 6, 7, 12, 13, 14, 16, 17, 20, 21, 22, 23]
const FROM_ZE_DAYS: readonly number[] = [
  2, 3, 4, 6, 7, 12, 13, 14, 16, 17, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31,
]

/**
 * `z 9:12` today, `ze 22. 11. v 9:12` on another day and with the year in another year: when
 * something started, as _čtení z ‹čas›_ has it (`13i`). _Ze_ follows how the number after it is
 * read, as `atTime` picks _ve_.
 */
export function fromMoment(instant: Temporal.Instant, today: Temporal.Instant): string {
  let time = inPrague(instant)
  if (formatDay(instant, today) === 'dnes') {
    let preposition = FROM_ZE_HOURS.includes(time.hour) ? 'ze' : 'z'
    return keepOneLetterWords(`${preposition} ${clockTime(instant)}`)
  }
  return keepOneLetterWords(`${fromDay(time.day)} ${formatMoment(instant, today)}`)
}

function fromDay(day: number): 'z' | 'ze' {
  return FROM_ZE_DAYS.includes(day) ? 'ze' : 'z'
}

/** `z 15. 9. 2027` or `ze 2. 9. 2027`, by how the day is read. */
export function fromPlainDate(day: Temporal.PlainDate): string {
  return keepOneLetterWords(`${fromDay(day.day)} ${formatPlainDate(day)}`)
}

/** `14. 11. v 8:30` in the year of `today`, `14. 11. 2025 v 8:30` in another (`00e`). */
export function formatMoment(instant: Temporal.Instant, today: Temporal.Instant): string {
  let date =
    pragueYear(instant) === pragueYear(today) ? formatDayMonth(instant) : formatDate(instant)
  return `${date} ${atTime(instant)}`
}
