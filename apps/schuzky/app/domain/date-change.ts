import { isCancellationPending } from './cancellation.ts'
import type { MeetingState } from './meeting-state.ts'
import { pragueInstant } from './time.ts'

/**
 * Moving a confirmed meeting to another of its proposed dates (`product.md` § Changing a confirmed
 * date): which dates are left to move it to, and when it can be moved at all.
 */

type Window = { endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime }

type ChangeableMeeting = {
  confirmedEvent: (Window & { cancelAttempt: { failedAt: Temporal.Instant | null } | null }) | null
  durationMinutes: number
  slots: readonly { id: number; startsAt: Temporal.PlainDateTime }[]
  state: MeetingState
}

/** Whether the event stands exactly on the proposed date starting at `start`: its start and length. */
export function isOnProposedDate(
  event: Window,
  start: Temporal.PlainDateTime,
  durationMinutes: number,
): boolean {
  return (
    event.startsAt.equals(start) && event.endsAt.equals(start.add({ minutes: durationMinutes }))
  )
}

/**
 * The proposed dates a confirmed meeting can move to at `at`, in the meeting's order: those still
 * to come but the one its event stands on. The date it was confirmed from is among them once
 * somebody moved the event off it in the calendar.
 */
export function datesToChangeTo<Meeting extends ChangeableMeeting>(
  meeting: Meeting,
  at: Temporal.Instant,
): Meeting['slots'][number][] {
  let { confirmedEvent: event, durationMinutes, slots } = meeting
  if (meeting.state !== 'confirmed' || event === null) return []
  return slots.filter(
    ({ startsAt }) =>
      Temporal.Instant.compare(pragueInstant(startsAt), at) > 0 &&
      !isOnProposedDate(event, startsAt, durationMinutes),
  )
}

/**
 * Whether the organiser can move the meeting to another date at `at`: until its event ends, while
 * another date is left, and not while a cancellation waits for the calendar, whose delete would
 * take the event just moved.
 */
export function canChangeDate(meeting: ChangeableMeeting, at: Temporal.Instant): boolean {
  let { confirmedEvent: event } = meeting
  if (meeting.state !== 'confirmed' || event === null || isCancellationPending(meeting)) {
    return false
  }
  if (Temporal.Instant.compare(pragueInstant(event.endsAt), at) <= 0) return false
  return datesToChangeTo(meeting, at).length > 0
}
