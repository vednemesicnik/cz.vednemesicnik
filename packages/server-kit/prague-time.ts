/** Instants as the Remix apps' screens say them: every time a person reads is Prague time. */

import { atClock } from '@vednemesicnik/ui/public/typography.ts'

export const TIME_ZONE = 'Europe/Prague'

/** The instant on Prague's wall clock. */
export function inPrague(instant: Temporal.Instant): Temporal.ZonedDateTime {
  return instant.toZonedDateTimeISO(TIME_ZONE)
}

/** `9:30`. */
export function clockTime(instant: Temporal.Instant): string {
  let time = inPrague(instant)
  return `${time.hour}:${String(time.minute).padStart(2, '0')}`
}

/** `ve 14:38`, `v 9:12`: the time with its preposition (`atClock`). */
export function atTime(instant: Temporal.Instant): string {
  return atClock(inPrague(instant).hour, clockTime(instant))
}

/** `17. 11. 2026`: a day kept without a time. */
export function formatPlainDate(date: Temporal.PlainDate): string {
  return `${date.day}. ${date.month}. ${date.year}`
}

/** `17. 11. 2026`: the day the instant falls on in Prague. */
export function formatDate(instant: Temporal.Instant): string {
  return formatPlainDate(inPrague(instant).toPlainDate())
}

/** `30. 11. 2026, 21:14`: when something happened, in a history. */
export function formatDateTime(instant: Temporal.Instant): string {
  return `${formatDate(instant)}, ${clockTime(instant)}`
}

/** `14. 9.`: the date without its year, where a short line has no room for it. */
export function formatDayMonth(instant: Temporal.Instant): string {
  let date = inPrague(instant)
  return `${date.day}. ${date.month}.`
}

/* The day of the week after _do_, in the genitive, which `Intl` does not give. */
const WEEKDAY_GENITIVE = ['pondělí', 'úterý', 'středy', 'čtvrtka', 'pátku', 'soboty', 'neděle']

/** `čtvrtka 10. prosince`: a day after _do_, without its year. */
export function formatDayGenitive(date: Temporal.PlainDate): string {
  let day = date.toLocaleString('cs', { day: 'numeric', month: 'long' })
  return `${WEEKDAY_GENITIVE[date.dayOfWeek - 1]} ${day}`
}

/** The year in Prague. */
export function pragueYear(instant: Temporal.Instant): number {
  return inPrague(instant).year
}

/** _dnes_, _včera_, or the date, as the access list says when somebody last signed in. */
export function formatDay(instant: Temporal.Instant, today: Temporal.Instant): string {
  let day = inPrague(instant).toPlainDate()
  let current = inPrague(today).toPlainDate()

  if (day.equals(current)) return 'dnes'
  if (day.equals(current.subtract({ days: 1 }))) return 'včera'
  return formatDate(instant)
}
