import { isCancellationPending } from './cancellation.ts'
import type { MeetingState } from './meeting-state.ts'
import { pragueInstant } from './time.ts'

/**
 * Whether the organiser can change the event of a confirmed meeting at `at`: until it ends, and not
 * while a cancellation waits for the calendar, whose delete would take the event just changed.
 */
export function canChangeEvent(
  meeting: {
    confirmedEvent: {
      cancelAttempt: { failedAt: Temporal.Instant | null } | null
      endsAt: Temporal.PlainDateTime
    } | null
    state: MeetingState
  },
  at: Temporal.Instant,
): boolean {
  let { confirmedEvent: event } = meeting
  if (meeting.state !== 'confirmed' || event === null || isCancellationPending(meeting)) {
    return false
  }
  return Temporal.Instant.compare(pragueInstant(event.endsAt), at) > 0
}
