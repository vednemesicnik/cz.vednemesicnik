/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-17T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/*
 * The times and dates every Remix app's screens write alike: `atTime` (`ve 14:38`),
 * `calendarDate` (`1. 12. 2026`) and `historyTime` (`1. 12. 2026, 9:40`).
 */
export {
  atTime,
  formatDate as calendarDate,
  formatDateTime as historyTime,
} from '@vednemesicnik/server-kit/prague-time.ts'
