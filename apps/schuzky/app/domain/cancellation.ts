import { pragueInstant } from './time.ts'

/** What a cancelled meeting says of the dates it leaves (`14u`, `14v`, `11d`). */

type Window = { endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime }

/**
 * The date a meeting had: the confirmed event, or else the event deleted in the calendar with no
 * date confirmed since. `null` when no date was ever confirmed.
 */
export function dateHad<Event, Deleted>(meeting: {
  confirmedEvent: Event | null
  deletedEvent: Deleted | null
}): Deleted | Event | null {
  return meeting.confirmedEvent ?? meeting.deletedEvent
}

/**
 * The dates a cancellation e-mail names, for its reader to free: the date the meeting had alone,
 * since confirming it dropped the others, or every proposed date that has not begun at `at`.
 */
export function cancelledDates(
  meeting: {
    confirmedEvent: Window | null
    deletedEvent: Window | null
    durationMinutes: number
    slots: readonly { startsAt: Temporal.PlainDateTime }[]
  },
  at: Temporal.Instant,
): Window[] {
  let had = dateHad(meeting)
  if (had !== null) return [{ endsAt: had.endsAt, startsAt: had.startsAt }]
  return meeting.slots
    .filter(({ startsAt }) => Temporal.Instant.compare(pragueInstant(startsAt), at) > 0)
    .map(({ startsAt }) => ({
      endsAt: startsAt.add({ minutes: meeting.durationMinutes }),
      startsAt,
    }))
}
