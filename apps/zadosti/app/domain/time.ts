import { atClock } from '@vednemesicnik/ui/public/typography.ts'

/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-01T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { optionalInstant, parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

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
  return calendarDay(instant.toZonedDateTimeISO(TIME_ZONE).toPlainDate())
}

/** The same for a day that came as one, such as the roster's. */
export function calendarDay({ day, month, year }: Temporal.PlainDate): string {
  return `${day}. ${month}. ${year}`
}

/** `22. 12. 2026 ve 14:05`, a moment within a sentence. */
export function calendarMoment(instant: Temporal.Instant): string {
  return `${calendarDate(instant)} ${atTime(instant)}`
}

/** `30. 11. 2026, 21:14`, a history's time (`20l`): the kit's, as every Remix app writes it. */
export { formatDateTime as historyTime } from '@vednemesicnik/server-kit/prague-time.ts'
