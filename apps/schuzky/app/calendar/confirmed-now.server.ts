import type { ConfirmedEvent } from '../data/calendar-events.server.ts'
import type { Meeting, MeetingStore } from '../data/meetings.server.ts'
import { pragueInstant } from '../domain/time.ts'
import type { DateConfirmation } from './confirm-date.server.ts'

/** A confirmed meeting and its event, as the organiser's change of them finds it. */
export type ConfirmedNow = {
  event: ConfirmedEvent
  isCalendarAnswering: boolean
  /** The event has ended, so nothing of it changes any more. */
  isOver: boolean
  meeting: Meeting
}

/**
 * Meeting `key` and its event as the calendar holds it now, or as last read while the calendar
 * does not answer; `null` once the meeting is not confirmed. Every change of a confirmed meeting
 * starts here and reads here again after a lost answer.
 */
export type ReadConfirmed = (key: string) => Promise<ConfirmedNow | null>

export function createReadConfirmed({
  confirmation,
  meetings,
  now,
}: {
  confirmation: Pick<DateConfirmation, 'keepHonest'>
  meetings: Pick<MeetingStore, 'find'>
  now: () => Temporal.Instant
}): ReadConfirmed {
  return async (key) => {
    let meeting = await meetings.find(key, now())
    if (meeting === null) return null
    let kept = await confirmation.keepHonest(meeting, now())
    if (kept === 'cancelled' || kept === 'changed') meeting = await meetings.find(key, now())
    let event = meeting?.state === 'confirmed' ? meeting.confirmedEvent : null
    if (meeting === null || event === null) return null
    let isOver = Temporal.Instant.compare(pragueInstant(event.endsAt), now()) <= 0
    return { event, isCalendarAnswering: kept !== 'silent', isOver, meeting }
  }
}
