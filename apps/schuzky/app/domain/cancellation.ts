import type { MeetingState } from './meeting-state.ts'
import { pragueInstant } from './time.ts'

/**
 * A meeting's cancellation: whether one waits for the calendar (`14s`), and what a cancelled
 * meeting says of the dates it leaves (`14u`, `14v`, `11d`).
 */

/**
 * Whether the organiser has sent the delete of the meeting's event and its answer is not known.
 * The event may be gone or go any moment, so a change of the meeting or its event waits.
 */
export function isCancellationPending(meeting: {
  confirmedEvent: { cancelAttempt: { failedAt: Temporal.Instant | null } | null } | null
  state: MeetingState
}): boolean {
  let attempt = meeting.state === 'confirmed' ? meeting.confirmedEvent?.cancelAttempt : null
  return attempt != null && attempt.failedAt === null
}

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
  return had === null ? datesToCome(meeting, at) : [{ endsAt: had.endsAt, startsAt: had.startsAt }]
}

/** Every proposed date that has not begun at `at`, with its end. */
export function datesToCome(
  meeting: { durationMinutes: number; slots: readonly { startsAt: Temporal.PlainDateTime }[] },
  at: Temporal.Instant,
): Window[] {
  return meeting.slots
    .filter(({ startsAt }) => Temporal.Instant.compare(pragueInstant(startsAt), at) > 0)
    .map(({ startsAt }) => ({
      endsAt: startsAt.add({ minutes: meeting.durationMinutes }),
      startsAt,
    }))
}
