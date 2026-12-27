import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'

/** How long a finished task stays on its board before it is in the archive alone. */
export const DONE_SHOWN_FOR = Temporal.Duration.from({ days: 30 })

/**
 * Since when a finished task is still on its board: whole days on the Prague calendar, so a task
 * never leaves the board in the middle of a day. The archive holds what was finished before.
 */
export function doneShownSince(today: Temporal.PlainDate): Temporal.Instant {
  return today.subtract(DONE_SHOWN_FOR).toZonedDateTime(TIME_ZONE).toInstant()
}
