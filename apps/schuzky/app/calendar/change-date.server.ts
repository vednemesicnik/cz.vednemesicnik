import type { CalendarEventStore } from '../data/calendar-events.server.ts'
import type { EventDeleteStore } from '../data/event-delete.server.ts'
import type { MeetingStore } from '../data/meetings.server.ts'
import { isCancellationPending } from '../domain/cancellation.ts'
import { isOnProposedDate } from '../domain/date-change.ts'
import { pragueInstant } from '../domain/time.ts'
import type { Calendar } from './calendar.server.ts'
import type { DateConfirmation } from './confirm-date.server.ts'
import { createReadConfirmed } from './confirmed-now.server.ts'
import { referenceTo } from './event-reference.ts'
import type { MeetingQueue } from './meeting-queue.server.ts'

/**
 * Moving a confirmed meeting to another of its proposed dates (`architecture.md` § Changing a
 * confirmed date): the same event first, the meeting's date second, so Google tells the guests and
 * a change that failed leaves both as they were.
 */

/** When the event takes place. */
export type EventWindow = { endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime }

/** What a change of the date came to. Only `changed` moved the meeting. */
export type DateChangeResult =
  /**
   * `isSent`: this request moved the event, so Google tells the guests. Otherwise the event stood on
   * the date asked for already, and the app cannot say who moved it nor whom Google told.
   */
  | { isSent: boolean; status: 'changed' }
  /**
   * This attempt moved nothing and told nobody. An earlier one whose answer was lost may still have,
   * while the calendar does not answer.
   */
  | { isCalendarAnswering: boolean; reason: 'refused' | 'unavailable'; status: 'failed' }
  | {
      /** Whether the calendar answered when the event was last read. */
      isCalendarAnswering: boolean
      status:
        /** A cancellation waits for the calendar's answer. */
        | 'cancelling'
        /** The event may have moved or still may; the next read of it tells. */
        | 'lost'
    }
  | {
      status:
        | 'begun'
        /** The event stands at another time than the organiser saw; nothing was sent. */
        | 'elsewhere'
        /** The meeting is not confirmed any more, or its event has ended. */
        | 'not-open'
        | 'unknown-slot'
    }

/** The event changed or went between its read and the change: look at it again. */
type MovedOn = { isCalendarAnswering: boolean; status: 'moved-on' }

/* An event found changed more often than this is left to the organiser's next attempt. */
const ROUNDS = 3

export type DateChangeRequest = {
  /** When the event took place as the organiser saw it; `null` when the form did not say. */
  from: EventWindow | null
  key: string
  slotId: number
}

export type DateChange = {
  /** Moves the event of meeting `key` for its organiser, who the caller has checked. */
  change(request: DateChangeRequest): Promise<DateChangeResult>
}

export function createDateChange({
  calendar,
  confirmation,
  eventDeletes,
  events,
  meetings,
  now,
  queue,
}: {
  calendar: Pick<Calendar, 'change'>
  confirmation: Pick<DateConfirmation, 'keepHonest'>
  eventDeletes: Pick<EventDeleteStore, 'forgetFailed'>
  events: Pick<CalendarEventStore, 'takeFound'>
  meetings: Pick<MeetingStore, 'find'>
  now: () => Temporal.Instant
  /** The one the texts' change and a cancellation wait in too. */
  queue: MeetingQueue
}): DateChange {
  let confirmedNow = createReadConfirmed({ confirmation, meetings, now })

  /** The organiser goes on with the meeting, so an earlier cancellation that failed is forgotten. */
  async function changed(key: string, eventId: string, isSent: boolean): Promise<DateChangeResult> {
    await eventDeletes.forgetFailed({ eventId, key })
    return { isSent, status: 'changed' }
  }

  async function changeOnce({
    from,
    key,
    slotId,
  }: DateChangeRequest): Promise<DateChangeResult | MovedOn> {
    let confirmed = await confirmedNow(key)
    if (confirmed === null || confirmed.isOver) return { status: 'not-open' }
    let { event, isCalendarAnswering, meeting } = confirmed
    if (isCancellationPending(meeting)) return { isCalendarAnswering, status: 'cancelling' }

    let slot = meeting.slots.find(({ id }) => id === slotId)
    if (slot === undefined) return { status: 'unknown-slot' }
    let { eventId } = event
    if (isOnProposedDate(event, slot.startsAt, meeting.durationMinutes)) {
      return changed(key, eventId, false)
    }
    if (Temporal.Instant.compare(pragueInstant(slot.startsAt), now()) <= 0) {
      return { status: 'begun' }
    }
    let isAsSeen =
      from !== null && event.startsAt.equals(from.startsAt) && event.endsAt.equals(from.endsAt)
    if (!isAsSeen) return { status: 'elsewhere' }

    let { etag } = event
    /* An event never read whole has nothing to guard the change with. */
    if (etag === null) return { isCalendarAnswering, reason: 'unavailable', status: 'failed' }
    let end = slot.startsAt.add({ minutes: meeting.durationMinutes })
    let result = await calendar.change(referenceTo(event), { end, start: slot.startsAt }, etag)
    switch (result.status) {
      case 'changed':
        await events.takeFound({ event: result.event, key, previousEtag: etag })
        return changed(key, eventId, true)
      case 'conflict':
      case 'gone':
        return { isCalendarAnswering, status: 'moved-on' }
      case 'failed':
        return { ...result, isCalendarAnswering }
      case 'lost': {
        let after = await confirmedNow(key)
        if (after === null || after.isOver) return { status: 'not-open' }
        return isOnProposedDate(after.event, slot.startsAt, after.meeting.durationMinutes)
          ? changed(key, eventId, true)
          : { isCalendarAnswering: after.isCalendarAnswering, status: 'lost' }
      }
    }
  }

  return {
    change: (request) =>
      queue(request.key, async () => {
        let isCalendarAnswering = true
        for (let round = 0; round < ROUNDS; round += 1) {
          let result = await changeOnce(request)
          if (result.status !== 'moved-on') return result
          isCalendarAnswering = result.isCalendarAnswering
        }
        return { isCalendarAnswering, reason: 'refused', status: 'failed' }
      }),
  }
}
