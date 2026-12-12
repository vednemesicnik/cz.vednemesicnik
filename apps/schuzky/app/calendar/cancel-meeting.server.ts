import type { EventDeleteStore } from '../data/event-delete.server.ts'
import type { Meeting, MeetingStore, PendingEmail } from '../data/meetings.server.ts'
import { canCancel } from '../domain/meeting-state.ts'
import type { Calendar } from './calendar.server.ts'
import type { DateConfirmation } from './confirm-date.server.ts'

/**
 * Cancelling a meeting in whatever state it is (`architecture.md` § Cancelling a confirmed
 * meeting): the app tells people while no date is confirmed, and a confirmed meeting's event goes
 * first, its state second, so Google tells them.
 */

/** What cancelling came to. Only `cancelled` changed the meeting. */
export type CancellationResult =
  /** `cancellations` are the e-mails left to the app; none where Google tells the guests. */
  | { cancellations: PendingEmail[]; status: 'cancelled'; toldBy: 'app' | 'calendar' }
  /** It is not known whether an earlier confirmation made its event (`settle`). */
  | { isCalendarAnswering: boolean; status: 'confirming' }
  /** The event is there still, and nobody was told anything. */
  | { reason: 'refused' | 'unavailable'; status: 'failed' }
  /** The event may or may not be gone; the next read of it tells. */
  | { status: 'lost' }
  /** The meeting is cancelled already, or over. */
  | { status: 'not-open' }

/** The meeting moved between voting and confirmed under the request: look at it again. */
type MovedOn = { status: 'moved-on' }

/* A meeting found moved more often than this is left to the organiser's next attempt. */
const ROUNDS = 3

export type MeetingCancellation = {
  /** Cancels meeting `key` for its organiser, who the caller has checked. */
  cancel(key: string): Promise<CancellationResult>
}

export function createMeetingCancellation({
  calendar,
  confirmation,
  eventDeletes,
  meetings,
  now,
}: {
  calendar: Pick<Calendar, 'delete'>
  confirmation: Pick<DateConfirmation, 'keepHonest' | 'settle'>
  eventDeletes: EventDeleteStore
  meetings: Pick<MeetingStore, 'cancel' | 'find' | 'finishCancellation'>
  now: () => Temporal.Instant
}): MeetingCancellation {
  /** Before a date is confirmed: an earlier confirmation is settled, and the app writes e-mails. */
  async function cancelUnconfirmed(key: string): Promise<CancellationResult | MovedOn> {
    let settlement = await confirmation.settle(key, now())
    if (settlement.status === 'waiting') {
      return { isCalendarAnswering: settlement.isCalendarAnswering, status: 'confirming' }
    }
    if (settlement.status === 'confirmed') return { status: 'moved-on' }
    let result = await meetings.cancel({ at: now(), dropping: settlement.dropping, key })
    switch (result.status) {
      case 'cancelled':
        return { ...result, toldBy: 'app' }
      case 'confirming':
        return { isCalendarAnswering: true, status: 'confirming' }
      case 'not-open':
        return { status: 'moved-on' }
    }
  }

  async function cancelConfirmed(
    meeting: Meeting,
    eventId: string,
  ): Promise<CancellationResult | MovedOn> {
    let { key } = meeting
    /* The event may have moved, or be gone: deleted by hand, it sends the meeting back to waiting
       for its date, and one an earlier delete took ends it here. */
    let kept = await confirmation.keepHonest(meeting, now())
    if (kept === 'cancelled') return { cancellations: [], status: 'cancelled', toldBy: 'calendar' }

    let sent = await eventDeletes.begin({ at: now(), eventId, key })
    if (sent === null) return { status: 'moved-on' }
    let { earlier, sentAt } = sent
    let isEarlierUnknown = earlier !== null && earlier.failedAt === null
    let deleted = await calendar.delete({ eventId })
    switch (deleted.status) {
      case 'deleted':
      case 'gone': {
        /* Gone with an earlier delete unanswered, the event went with that one. */
        let known = isEarlierUnknown ? 'deleted' : deleted.status
        let result = await meetings.finishCancellation({ at: now(), eventId, key, known, sentAt })
        return result.status === 'cancelled' ? result : { status: 'moved-on' }
      }
      case 'failed':
        await eventDeletes.restore({ earlier, eventId, key, sentAt })
        /* This one did nothing, but the earlier one still may have. */
        return isEarlierUnknown ? { status: 'lost' } : deleted
      case 'lost':
        return { status: 'lost' }
    }
  }

  return {
    async cancel(key) {
      for (let round = 0; round < ROUNDS; round += 1) {
        let meeting = await meetings.find(key, now())
        if (meeting === null || !canCancel(meeting, now())) return { status: 'not-open' }
        let event = meeting.state === 'confirmed' ? meeting.confirmedEvent : null
        let result =
          event === null
            ? await cancelUnconfirmed(key)
            : await cancelConfirmed(meeting, event.eventId)
        if (result.status !== 'moved-on') return result
      }
      return { isCalendarAnswering: true, status: 'confirming' }
    },
  }
}
