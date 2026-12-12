import type { EventDeleteStore } from '../data/event-delete.server.ts'
import type { MeetingStore, PendingEmail } from '../data/meetings.server.ts'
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

const TOLD_BY_CALENDAR: CancellationResult = {
  cancellations: [],
  status: 'cancelled',
  toldBy: 'calendar',
}

/* A meeting found moved more often than this is left to the organiser's next attempt. */
const ROUNDS = 3

export type MeetingCancellation = {
  /**
   * Cancels meeting `key` for its organiser, who the caller has checked. One at a time for each
   * meeting, so a second tab's delete knows how the first one ended.
   */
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

  /** Whether a visit saw the event gone and finished the cancellation in the meantime. */
  async function isFinished(key: string): Promise<boolean> {
    return (await meetings.find(key, now()))?.state === 'cancelled'
  }

  async function cancelConfirmed(
    key: string,
    eventId: string,
  ): Promise<CancellationResult | MovedOn> {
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
        if (await isFinished(key)) {
          if (isEarlierUnknown) return TOLD_BY_CALENDAR
          /* No delete of the app's did it, so somebody deleted the event in the calendar. */
          let finish = { at: now(), eventId, key, known: 'gone', sentAt } as const
          let result = await meetings.finishCancellation(finish)
          return result.status === 'cancelled' ? result : { status: 'not-open' }
        }
        /* This one did nothing, but the earlier one still may have. */
        return isEarlierUnknown ? { status: 'lost' } : deleted
      case 'lost':
        return (await isFinished(key)) ? TOLD_BY_CALENDAR : { status: 'lost' }
    }
  }

  async function cancelOnce(key: string): Promise<CancellationResult> {
    for (let round = 0; round < ROUNDS; round += 1) {
      let meeting = await meetings.find(key, now())
      if (meeting?.state === 'confirmed') {
        /* The event may have moved, its end with it, or be gone: deleted by hand, it sends the
           meeting back to waiting for its date, and one an earlier delete took ends it here. */
        let kept = await confirmation.keepHonest(meeting, now())
        if (kept === 'cancelled') return TOLD_BY_CALENDAR
        if (kept === 'changed') meeting = await meetings.find(key, now())
      }
      if (meeting === null || !canCancel(meeting, now())) return { status: 'not-open' }
      let event = meeting.state === 'confirmed' ? meeting.confirmedEvent : null
      let result =
        event === null ? await cancelUnconfirmed(key) : await cancelConfirmed(key, event.eventId)
      if (result.status !== 'moved-on') return result
    }
    return { isCalendarAnswering: true, status: 'confirming' }
  }

  /** The last cancellation sent of each meeting, while it runs. */
  let running = new Map<string, Promise<CancellationResult>>()

  return {
    async cancel(key) {
      let earlier = running.get(key)
      let current = (earlier ?? Promise.resolve()).then(
        () => cancelOnce(key),
        () => cancelOnce(key),
      )
      running.set(key, current)
      try {
        return await current
      } finally {
        if (running.get(key) === current) running.delete(key)
      }
    },
  }
}
