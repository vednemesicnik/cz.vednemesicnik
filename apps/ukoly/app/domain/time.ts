import { clockTime, formatPlainDate, inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-17T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/*
 * The times and dates every Remix app's screens write alike: `atTime` (`ve 14:38`),
 * `clockTime` (`14:38`), `calendarDate` (`1. 12. 2026`) and `historyTime` (`1. 12. 2026, 9:40`).
 */
export {
  atTime,
  clockTime,
  formatDate as calendarDate,
  formatDateTime as historyTime,
} from '@vednemesicnik/server-kit/prague-time.ts'

/** The Prague calendar day `instant` falls on. */
export function pragueDay(instant: Temporal.Instant): Temporal.PlainDate {
  return inPrague(instant).toPlainDate()
}

/** `3. listopadu 2026`. */
export function longDate(day: Temporal.PlainDate): string {
  return day.toLocaleString('cs', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** `10. 12.`, or `10. 1. 2027` for a day of another year than `today`. */
export function shortDate(day: Temporal.PlainDate, today: Temporal.PlainDate): string {
  return day.year === today.year ? `${day.day}. ${day.month}.` : formatPlainDate(day)
}

/** `od 26. listopadu`, `od 26. listopadu 2025`, and for something of today `dnes od 14:02`. */
export function sinceText(since: Temporal.Instant, at: Temporal.Instant): string {
  let [day, today] = [pragueDay(since), pragueDay(at)]
  if (day.equals(today)) return `dnes od ${clockTime(since)}`
  if (day.year !== today.year) return `od ${longDate(day)}`
  return `od ${day.toLocaleString('cs', { day: 'numeric', month: 'long' })}`
}

/** `od 26. 11.`, on a phone; for something of today `dnes od 14:02`. */
export function shortSinceText(since: Temporal.Instant, at: Temporal.Instant): string {
  let [day, today] = [pragueDay(since), pragueDay(at)]
  return day.equals(today) ? `dnes od ${clockTime(since)}` : `od ${shortDate(day, today)}`
}
