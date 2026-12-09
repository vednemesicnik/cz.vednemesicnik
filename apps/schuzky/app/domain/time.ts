import { atClock } from '@vednemesicnik/ui/public/typography.ts'

/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-09T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/* The association's clock, whatever the server's. */
const TIME_ZONE = 'Europe/Prague'

function inPrague(instant: Temporal.Instant): Temporal.ZonedDateTime {
  return instant.toZonedDateTimeISO(TIME_ZONE)
}

/** `21:40`, as the screens write a time. */
export function clockTime(instant: Temporal.Instant): string {
  let time = inPrague(instant)
  return `${time.hour}:${String(time.minute).padStart(2, '0')}`
}

/** `ve 14:38`, `v 9:12`: the time with its preposition, as Publikace writes it (`atClock`). */
export function atTime(instant: Temporal.Instant): string {
  return atClock(inPrague(instant).hour, clockTime(instant))
}

/** `1. 12. 2026`, as the screens write a date; a month is never a word. */
export function calendarDate(instant: Temporal.Instant): string {
  let date = inPrague(instant)
  return `${date.day}. ${date.month}. ${date.year}`
}

/** _dnes_, _včera_, or the date, as the access list says when somebody last signed in (`16a`). */
export function dayOf(instant: Temporal.Instant, today: Temporal.Instant): string {
  let day = inPrague(instant).toPlainDate()
  let current = inPrague(today).toPlainDate()

  if (day.equals(current)) return 'dnes'
  if (day.equals(current.subtract({ days: 1 }))) return 'včera'
  return calendarDate(instant)
}
