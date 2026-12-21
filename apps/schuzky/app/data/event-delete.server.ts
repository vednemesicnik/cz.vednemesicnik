import type { Database } from 'remix/data-table'
import { and, eq, isNull, notNull, or } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { pragueInstant, stamp } from '../domain/time.ts'
import { stateIn } from './meeting-moves.server.ts'
import { calendarEvents, type CalendarEventsRow } from './schema.generated.ts'

/**
 * The organiser's attempt to delete a confirmed meeting's event, written on the event's row before
 * Google is called (`architecture.md` § Cancelling a confirmed meeting). The cancellation it ends
 * with is `finishCancellation` in `cancel-meeting.server.ts`.
 */

/** The last attempt to delete a confirmed meeting's event: not known yet, or known to have failed. */
export type CancelAttempt = {
  /** When the event turned out to be there still; `null` while the answer is not known. */
  failedAt: Temporal.Instant | null
  sentAt: Temporal.Instant
}

/** One sending of the delete, with the attempt it took the place of. */
export type DeleteSent = { earlier: CancelAttempt | null; sentAt: Temporal.Instant }

type EventOf = { eventId: string; key: string }

export type EventDeleteStore = {
  /**
   * Writes that the event is about to be deleted, in one guarded transaction: the meeting is
   * confirmed, the event is its live one and has not ended. `null` when any of it holds no more.
   * `sentAt` is later than any earlier attempt's, so it tells two sendings apart.
   */
  begin(begun: EventOf & { at: Temporal.Instant }): Promise<DeleteSent | null>
  /**
   * Forgets an attempt that failed, once the organiser has gone on with the meeting; one whose
   * answer is not known stays.
   */
  forgetFailed(event: EventOf): Promise<void>
  /** Marks an attempt failed, unless the delete has been sent again since. */
  markFailed(failed: EventOf & { at: Temporal.Instant; sentAt: Temporal.Instant }): Promise<void>
  /** Puts the earlier attempt back after a refusal, unless the delete has been sent again since. */
  restore(refused: EventOf & DeleteSent): Promise<void>
}

/**
 * Whether no delete of a row of `calendar_events` waits for its answer, as `isCancellationPending`
 * says it of a meeting: for the guard of a write that must not touch such an event.
 */
export const NO_DELETE_PENDING = or(
  isNull(calendarEvents.delete_sent_at),
  notNull(calendarEvents.delete_failed_at),
)

/** The live event `eventId` of meeting `key`: made, and not deleted. */
export function isLiveEvent({ eventId, key }: EventOf) {
  return and(
    eq(calendarEvents.meeting_key, key),
    eq(calendarEvents.event_id, eventId),
    eq(calendarEvents.status, 'created'),
    isNull(calendarEvents.deleted_at),
  )
}

/** The attempt a row of `calendar_events` carries. */
export function cancelAttemptOf(row: CalendarEventsRow): CancelAttempt | null {
  if (row.delete_sent_at === null) return null
  return {
    failedAt: row.delete_failed_at === null ? null : Temporal.Instant.from(row.delete_failed_at),
    sentAt: Temporal.Instant.from(row.delete_sent_at),
  }
}

export function createEventDeleteStore(database: Database): EventDeleteStore {
  return {
    begin({ at, eventId, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<DeleteSent | null> => {
          if ((await stateIn(transaction, key, at)) !== 'confirmed') return null
          let row = await transaction.findOne(calendarEvents, {
            where: isLiveEvent({ eventId, key }),
          })
          if (row === null) return null
          let endsAt = Temporal.PlainDateTime.from(row.ends_at)
          if (Temporal.Instant.compare(pragueInstant(endsAt), at) <= 0) return null

          let earlier = cancelAttemptOf(row)
          /* Compared as stored, to the millisecond. */
          let isLater = earlier === null || stamp(at) > stamp(earlier.sentAt)
          let sentAt = isLater ? at : earlier!.sentAt.add({ milliseconds: 1 })
          await transaction.update(calendarEvents, row.id, {
            delete_failed_at: null,
            delete_sent_at: stamp(sentAt),
          })
          return { earlier, sentAt }
        }),
      )
    },

    forgetFailed({ eventId, key }) {
      return oneAtATime(database, async () => {
        await database.updateMany(
          calendarEvents,
          { delete_failed_at: null, delete_sent_at: null },
          { where: and(isLiveEvent({ eventId, key }), notNull(calendarEvents.delete_failed_at)) },
        )
      })
    },

    markFailed({ at, eventId, key, sentAt }) {
      return oneAtATime(database, async () => {
        await database.updateMany(
          calendarEvents,
          { delete_failed_at: stamp(at) },
          {
            where: and(
              isLiveEvent({ eventId, key }),
              eq(calendarEvents.delete_sent_at, stamp(sentAt)),
              isNull(calendarEvents.delete_failed_at),
            ),
          },
        )
      })
    },

    restore({ earlier, eventId, key, sentAt }) {
      let earlierSent = earlier === null ? null : stamp(earlier.sentAt)
      let earlierFailed = earlier?.failedAt == null ? null : stamp(earlier.failedAt)
      return oneAtATime(database, async () => {
        await database.updateMany(
          calendarEvents,
          { delete_failed_at: earlierFailed, delete_sent_at: earlierSent },
          {
            where: and(
              isLiveEvent({ eventId, key }),
              eq(calendarEvents.delete_sent_at, stamp(sentAt)),
            ),
          },
        )
      })
    },
  }
}
