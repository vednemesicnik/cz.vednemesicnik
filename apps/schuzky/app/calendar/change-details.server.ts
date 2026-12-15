import type { CalendarEventStore } from '../data/calendar-events.server.ts'
import type { EventDeleteStore } from '../data/event-delete.server.ts'
import type { EventDetailChangeStore } from '../data/event-detail-changes.server.ts'
import type { MeetingStore } from '../data/meetings.server.ts'
import { isCancellationPending } from '../domain/cancellation.ts'
import { type DetailTexts, hasTexts } from '../domain/detail-texts.ts'
import { changedDetails, type DetailsForm } from '../domain/details-change.ts'
import type { Calendar, EventTextChange } from './calendar.server.ts'
import type { DateConfirmation } from './confirm-date.server.ts'
import { createReadConfirmed } from './confirmed-now.server.ts'
import { eventDescription } from './event-description.ts'
import { referenceTo } from './event-reference.ts'
import type { MeetingQueue } from './meeting-queue.server.ts'

/**
 * Changing a confirmed meeting's title, description and place (`architecture.md` § Changing a
 * confirmed meeting's details): the event first, the meeting second, so Google tells the guests and
 * a change that failed leaves both as they were. The meeting's texts are written only by whoever
 * stores the event as read with the change's id (`takeFound`), this request or a later visit.
 */

/** What a save came to. Only after `saved` the meeting says what was typed. */
export type DetailsChangeResult =
  /** `isSent`: this request changed the event, so Google tells the guests. */
  | { isSent: boolean; status: 'saved' }
  /**
   * This attempt changed nothing and told nobody. An earlier one whose answer was lost may still
   * have, while the calendar does not answer.
   */
  | { isCalendarAnswering: boolean; reason: 'refused' | 'unavailable'; status: 'failed' }
  | {
      /** Whether the calendar answered when the event was last read. */
      isCalendarAnswering: boolean
      status:
        /** A cancellation waits for the calendar's answer. */
        | 'cancelling'
        /** The event may have changed or still may; the next read of it tells. */
        | 'lost'
    }
  /** The meeting is not confirmed any more, or its event has ended. */
  | { status: 'not-open' }

/** The event or the meeting changed between its read and the change: look at it again. */
type MovedOn = { isCalendarAnswering: boolean; status: 'moved-on' }

/* An event found changed more often than this is left to the organiser's next attempt. */
const ROUNDS = 3

export type DetailsChange = {
  /** Saves `form`, whose texts the caller has checked, for the organiser, who it has checked too. */
  change(request: { form: DetailsForm; key: string }): Promise<DetailsChangeResult>
}

export function createDetailsChange({
  calendar,
  confirmation,
  detailChanges,
  eventDeletes,
  events,
  meetings,
  now,
  origin,
  queue,
}: {
  calendar: Pick<Calendar, 'change'>
  confirmation: Pick<DateConfirmation, 'keepHonest'>
  detailChanges: EventDetailChangeStore
  eventDeletes: Pick<EventDeleteStore, 'forgetFailed'>
  events: Pick<CalendarEventStore, 'takeFound'>
  meetings: Pick<MeetingStore, 'find'>
  now: () => Temporal.Instant
  /** Where the app is reached, for the event's link back to the meeting. */
  origin: string
  /** The one the date's change and a cancellation wait in too. */
  queue: MeetingQueue
}): DetailsChange {
  let confirmedNow = createReadConfirmed({ confirmation, meetings, now })

  /** The change of the event that gives it `texts`, its description with the link back. */
  function eventChange(key: string, changeId: string, texts: DetailTexts): EventTextChange {
    let { description } = texts
    if (description === undefined) return { ...texts, changeId }
    return { ...texts, changeId, description: eventDescription({ description, key }, origin) }
  }

  /** The organiser goes on with the meeting, so an earlier cancellation that failed is forgotten. */
  async function saved(key: string, eventId: string): Promise<DetailsChangeResult> {
    await eventDeletes.forgetFailed({ eventId, key })
    return { isSent: true, status: 'saved' }
  }

  async function changeOnce(
    key: string,
    form: DetailsForm,
  ): Promise<DetailsChangeResult | MovedOn> {
    let confirmed = await confirmedNow(key)
    if (confirmed === null || confirmed.isOver) return { status: 'not-open' }
    let { event, isCalendarAnswering, meeting } = confirmed
    if (isCancellationPending(meeting)) return { isCalendarAnswering, status: 'cancelling' }

    let { eventId } = event
    /* Read at once: a visitor may have stored an earlier change since the meeting was found. */
    let current = await detailChanges.now({ eventId, key })
    if (current === null) return { isCalendarAnswering, status: 'moved-on' }
    let { etag } = current
    let texts = changedDetails(current.details, form, current.mayLand)
    if (Object.keys(texts).length === 0) return { isSent: false, status: 'saved' }

    /* An event never read whole has nothing to guard the change with. */
    if (etag === null) return { isCalendarAnswering, reason: 'unavailable', status: 'failed' }
    let changeId = await detailChanges.begin({ at: now(), etag, eventId, key, texts })
    if (changeId === null) return { isCalendarAnswering, status: 'moved-on' }
    let result = await calendar.change(referenceTo(event), eventChange(key, changeId, texts), etag)
    switch (result.status) {
      case 'changed':
        await events.takeFound({ event: result.event, key, previousEtag: etag })
        return saved(key, eventId)
      case 'conflict':
      case 'gone':
        await detailChanges.forget(changeId)
        return { isCalendarAnswering, status: 'moved-on' }
      case 'failed':
        await detailChanges.forget(changeId)
        return { ...result, isCalendarAnswering }
      case 'lost': {
        let after = await confirmedNow(key)
        if (after === null) return { status: 'not-open' }
        let left = await detailChanges.now({ eventId, key })
        if (left?.mayLand) {
          return { isCalendarAnswering: after.isCalendarAnswering, status: 'lost' }
        }
        /*
         * Past the event's end too: what landed before it is saved. Texts the meeting does not have
         * can land no more, since the event has changed or is another one.
         */
        return left !== null && hasTexts(left.details, texts)
          ? saved(key, eventId)
          : { isCalendarAnswering: after.isCalendarAnswering, status: 'moved-on' }
      }
    }
  }

  return {
    change: ({ form, key }) =>
      queue(key, async () => {
        let isCalendarAnswering = true
        for (let round = 0; round < ROUNDS; round += 1) {
          let result = await changeOnce(key, form)
          if (result.status !== 'moved-on') return result
          isCalendarAnswering = result.isCalendarAnswering
        }
        return { isCalendarAnswering, reason: 'refused', status: 'failed' }
      }),
  }
}
