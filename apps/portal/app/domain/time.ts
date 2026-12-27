/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-17T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/* `ve 14:38`: the time as every Remix app's screens write it. */
export { atTime } from '@vednemesicnik/server-kit/prague-time.ts'
