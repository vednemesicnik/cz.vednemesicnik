import { inPrague, TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'

/** How long a task is kept once it is done or cancelled, and a board once it is closed. */
const KEPT_FOR = Temporal.Duration.from({ years: 3 })

/**
 * The day something that ended at `endedAt` is deleted: whole days on the Prague calendar, so that
 * the day Settings names for a closed board is the day it goes, whatever the hour the job runs at.
 */
export function deletionDay(endedAt: Temporal.Instant): Temporal.PlainDate {
  return inPrague(endedAt).toPlainDate().add(KEPT_FOR)
}

/** The moment before which has ended everything whose `deletionDay` is `today` or earlier. */
export function dueBefore(today: Temporal.PlainDate): Temporal.Instant {
  let day = today.subtract(KEPT_FOR)
  let next = day.add({ days: 1 })
  /* What ended on 29 February is due on the 28th with what ended a day earlier. */
  let lastDue = Temporal.PlainDate.compare(next.add(KEPT_FOR), today) <= 0 ? next : day
  return lastDue.add({ days: 1 }).toZonedDateTime(TIME_ZONE).toInstant()
}
