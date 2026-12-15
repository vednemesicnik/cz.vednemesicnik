import {
  ATTEMPT_SETTLES_AFTER,
  type AttemptSent,
  type CalendarEventStore,
  type SentAttempt,
} from '../data/calendar-events.server.ts'
import type { AssociationCalendarStore } from '../data/association-calendar.server.ts'
import type { EventDeleteStore } from '../data/event-delete.server.ts'
import type { Meeting, MeetingStore } from '../data/meetings.server.ts'
import { isCancellationPending } from '../domain/cancellation.ts'
import { pragueInstant } from '../domain/time.ts'
import type { Calendar, CalendarEvent, StoredEvent } from './calendar.server.ts'
import { eventDescription } from './event-description.ts'
import { referenceTo } from './event-reference.ts'

/**
 * Confirming a date and keeping the event honest (`architecture.md` § Confirming a date, § Keeping
 * the event honest): the event first, the state second. Every write goes through the store, and
 * Google is called between them, never inside one.
 */

/**
 * What a confirmation came to. `confirmed` carries the date the calendar holds, which is an
 * earlier attempt's when one turned out to exist; `lost` left the attempt to be read next time;
 * `in-flight` found another confirmation still waiting on Google and called nothing; `no-meet` is a
 * calendar that takes the event only without a Meet link.
 */
export type ConfirmResult =
  | { endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime; status: 'confirmed' }
  | { reason: 'no-meet' | 'refused' | 'unavailable'; status: 'failed' }
  | { status: 'begun' | 'in-flight' | 'lost' | 'not-open' | 'unknown-slot' }

/**
 * What is known of an attempt to confirm before a write that would contradict it. `clear` lets
 * the write go on and drop the attempt in its own transaction; `waiting` refuses it, for
 * `ATTEMPT_SETTLES_AFTER` at most, or for as long as the calendar does not answer.
 */
export type Settlement =
  | { dropping: AttemptSent | null; status: 'clear' }
  | { status: 'confirmed' }
  | { isCalendarAnswering: boolean; status: 'waiting' }

/**
 * What reading a confirmed meeting's event came to. `cancelled` finished the organiser's
 * cancellation, whose delete had lost its answer; `changed` wrote something else; `silent` got no
 * answer from the calendar.
 */
export type KeptHonest = 'cancelled' | 'changed' | 'silent' | 'unchanged'

/** The calendar a newly confirmed meeting's event goes into, `null` before one is picked. */
export type ConfirmingCalendar = Pick<AssociationCalendarStore, 'find' | 'recordWithoutMeet'>

type ConfirmRequest = { at: Temporal.Instant; hasMeet: boolean; key: string; slotId: number }

export type DateConfirmation = {
  /** Confirms `slotId` of meeting `key` for its organiser, who the caller has checked. */
  confirm(request: ConfirmRequest): Promise<ConfirmResult>
  /**
   * Reads a confirmed meeting's event and takes what changed there: the new time of a moved
   * event, the tombstone of a deleted one, and what became of a delete that lost its answer.
   */
  keepHonest(meeting: Meeting, at: Temporal.Instant): Promise<KeptHonest>
  /**
   * Finishes a pending attempt whose event turned out to exist, as the organiser opens the
   * meeting. Whether it confirmed the meeting.
   */
  resolve(key: string, at: Temporal.Instant): Promise<boolean>
  /**
   * Finds out what became of a pending attempt, before meeting `key` is edited, cancelled or
   * more people are invited: its retry would otherwise invite everybody to a date the edit has just
   * removed, or to a meeting that is off.
   */
  settle(key: string, at: Temporal.Instant): Promise<Settlement>
}

/** Whether an insert sent at `sentAt` may still make its event. */
function mayStillLand(sentAt: Temporal.Instant, at: Temporal.Instant): boolean {
  return Temporal.Instant.compare(at, sentAt.add(ATTEMPT_SETTLES_AFTER)) < 0
}

export function createDateConfirmation(dependencies: {
  associationCalendar: ConfirmingCalendar
  calendar: Pick<Calendar, 'insert' | 'read'>
  eventDeletes: Pick<EventDeleteStore, 'markFailed'>
  events: CalendarEventStore
  meetings: MeetingStore
  origin: string
}): DateConfirmation {
  let { associationCalendar, calendar, eventDeletes, events, meetings, origin } = dependencies

  async function finished(
    key: string,
    event: StoredEvent,
    at: Temporal.Instant,
  ): Promise<ConfirmResult> {
    let isConfirmed = await events.finish({ at, event, key })
    if (!isConfirmed) {
      /* Another request may have finished this very event first, as a visit to the meeting does. */
      let meeting = await meetings.find(key, at)
      let isSame =
        meeting?.state === 'confirmed' && meeting.confirmedEvent?.eventId === event.eventId
      if (!isSame) return { status: 'not-open' }
    }
    return { endsAt: event.end, startsAt: event.start, status: 'confirmed' }
  }

  /**
   * The event `eventId` is there although its delete was sent at `sentAt`: once
   * `ATTEMPT_SETTLES_AFTER` has passed, the delete never reached it. Whether that was written.
   */
  async function failOverdueDelete(
    sent: { eventId: string; key: string; sentAt: Temporal.Instant },
    at: Temporal.Instant,
  ): Promise<boolean> {
    if (Temporal.Instant.compare(at, sent.sentAt.add(ATTEMPT_SETTLES_AFTER)) < 0) return false
    await eventDeletes.markFailed({ ...sent, at })
    return true
  }

  async function confirm({ at, hasMeet, key, slotId }: ConfirmRequest): Promise<ConfirmResult> {
    let picked = await associationCalendar.find()
    if (picked === null) return { reason: 'unavailable', status: 'failed' }
    let request = { at, calendar: picked, hasMeet, key, slotId }
    let retaken: SentAttempt | null = null
    let begun = await events.begin(request)

    if (begun.status === 'pending') {
      /* An earlier attempt lost its answer: the event it asked for may exist. */
      let read = await calendar.read(referenceTo(begun.attempt), null)
      if (read.status === 'found') return finished(key, read.event, at)
      if (read.status === 'missing') {
        let { attemptedAt, startsAt } = begun.attempt
        let hasBegun = Temporal.Instant.compare(pragueInstant(startsAt), at) <= 0
        /* It is not sent again, and a new attempt beside it could make a second event. */
        if (hasBegun && mayStillLand(attemptedAt, at)) return { status: 'lost' }
        /*
         * Google never made it, or its insert is still on the way: send it again as it was, so
         * either way the calendar holds one event, on the earlier attempt's date.
         */
        retaken = begun.attempt
        begun = await events.begin({ ...request, retaking: retaken.eventId })
      } else if (read.status === 'deleted') {
        await events.drop(key, begun.attempt.eventId)
        begun = await events.begin(request)
      } else {
        /* Until the earlier attempt is known, whatever fails speaks as its lost answer did. */
        return { status: 'lost' }
      }
    }
    if (begun.status !== 'started') {
      return begun.status === 'pending' ? { status: 'in-flight' } : { status: begun.status }
    }

    let { attempt } = begun
    /* Read once the attempt stands: from then on no edit changes the meeting under it. */
    let meeting = await meetings.find(key, at)
    if (meeting === null) return { status: 'not-open' }
    let event: CalendarEvent = {
      attendees: meeting.invitees.map((invitee) => invitee.email),
      calendarId: attempt.calendar.id,
      description: eventDescription(meeting, origin),
      end: attempt.endsAt,
      guestsCanSeeOtherGuests: !(await events.hadOpenLink(key)),
      hasMeet: attempt.hasMeet,
      id: attempt.eventId,
      place: meeting.place,
      requestId: attempt.requestId,
      start: attempt.startsAt,
      title: meeting.title,
    }
    let inserted = await calendar.insert(event)
    switch (inserted.status) {
      case 'created':
        return finished(key, inserted.event, at)
      case 'failed': {
        let hasNoMeet = inserted.reason === 'no-meet'
        if (hasNoMeet) await associationCalendar.recordWithoutMeet(attempt.calendar.id)
        let earlier = attempt.eventId === retaken?.eventId ? retaken : null
        if (earlier !== null) {
          let { attemptedAt, eventId } = earlier
          /* Only this sending was refused: the event of the one before it may still appear. */
          if (mayStillLand(attemptedAt, at)) {
            await events.takeBack({ attemptedAt, eventId, key, resentAt: at })
            return { status: 'lost' }
          }
        }
        await events.drop(key, attempt.eventId)
        if (hasNoMeet && earlier !== null) {
          /* Trying again goes into the calendar picked since, once the dialog has named it. */
          if (attempt.calendar.id !== picked.id) return { reason: 'refused', status: 'failed' }
          /* What was refused is the earlier attempt; without a link the date may go through. */
          if (!hasMeet) return confirm({ at, hasMeet, key, slotId })
        }
        return { reason: inserted.reason, status: 'failed' }
      }
      case 'lost':
        return { status: 'lost' }
    }
  }

  return {
    confirm,

    async keepHonest(meeting, at) {
      let { confirmedEvent: event, key } = meeting
      if (meeting.state !== 'confirmed' || event === null) return 'unchanged'
      let { eventId } = event
      let attempt = isCancellationPending(meeting) ? event.cancelAttempt : null
      let sent = attempt === null ? null : { eventId, key, sentAt: attempt.sentAt }
      /* Meet may make the link later than the event, and nothing says that the `etag` changes with it. */
      let isLinkMissing = event.hasMeet && event.meetLink === null
      /* Read even after the stored end: the event may have been moved before it, unnoticed. */
      let read = await calendar.read(referenceTo(event), isLinkMissing ? null : event.etag)
      if (
        read.status === 'found' &&
        read.event.etag === event.etag &&
        read.event.meetLink === null
      ) {
        read = { status: 'unchanged' }
      }
      switch (read.status) {
        case 'found':
          await events.takeFound({ event: read.event, key, previousEtag: event.etag })
          if (sent !== null) await failOverdueDelete(sent, at)
          return 'changed'
        case 'deleted': {
          if (sent !== null) {
            /* Past the stored end too: the organiser cancelled it before. */
            let { status } = await meetings.finishCancellation({ ...sent, at, known: 'read' })
            return status === 'cancelled' ? 'cancelled' : 'changed'
          }
          /* A meeting that has taken place keeps the date it took place on. */
          if (Temporal.Instant.compare(pragueInstant(event.endsAt), at) <= 0) return 'unchanged'
          return (await events.tombstone({ at, eventId, key })) ? 'changed' : 'unchanged'
        }
        case 'unchanged':
          return sent !== null && (await failOverdueDelete(sent, at)) ? 'changed' : 'unchanged'
        case 'missing':
          return 'unchanged'
        case 'unavailable':
          return 'silent'
      }
    },

    async resolve(key, at) {
      let attempt = await events.pending(key)
      if (attempt === null) return false
      let read = await calendar.read(referenceTo(attempt), null)
      if (read.status !== 'found') return false
      return (await finished(key, read.event, at)).status === 'confirmed'
    },

    async settle(key, at) {
      let attempt = await events.pending(key)
      if (attempt === null) return { dropping: null, status: 'clear' }
      let dropping = { attemptedAt: attempt.attemptedAt, eventId: attempt.eventId }
      let read = await calendar.read(referenceTo(attempt), null)
      switch (read.status) {
        case 'found': {
          let result = await finished(key, read.event, at)
          /* Not confirmed when the attempt went in the meantime: the write checks what is there. */
          return result.status === 'confirmed'
            ? { status: 'confirmed' }
            : { dropping: null, status: 'clear' }
        }
        case 'deleted':
          return { dropping, status: 'clear' }
        case 'missing': {
          let knownBy = attempt.attemptedAt.add(ATTEMPT_SETTLES_AFTER)
          return Temporal.Instant.compare(at, knownBy) < 0
            ? { isCalendarAnswering: true, status: 'waiting' }
            : { dropping, status: 'clear' }
        }
        case 'unavailable':
        case 'unchanged':
          return { isCalendarAnswering: false, status: 'waiting' }
      }
    },
  }
}
