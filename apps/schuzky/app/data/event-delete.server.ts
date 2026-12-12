import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { parseStamp, pragueInstant, stamp } from '../domain/time.ts'
import { stateIn } from './meeting-moves.server.ts'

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
 * Whether the delete of a row of `calendar_events` waits for its answer, as `isCancellationPending`
 * says it in TypeScript: for the guard of a write that must not touch such an event.
 */
export const DELETE_PENDING = sql`(delete_sent_at IS NOT NULL AND delete_failed_at IS NULL)`

/** The attempt a row of `calendar_events` carries. */
export function cancelAttemptOf(row: Record<string, unknown>): CancelAttempt | null {
  let sentAt = parseStamp(row['delete_sent_at'])
  return sentAt === null ? null : { failedAt: parseStamp(row['delete_failed_at']), sentAt }
}

export function createEventDeleteStore(database: Database): EventDeleteStore {
  return {
    begin({ at, eventId, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<DeleteSent | null> => {
          if ((await stateIn(db, key, at)) !== 'confirmed') return null
          let found = await db.exec(
            sql`SELECT ends_at, delete_sent_at, delete_failed_at FROM calendar_events
              WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'created'
                AND deleted_at IS NULL`,
          )
          let row = found.rows?.[0]
          if (row === undefined) return null
          let endsAt = Temporal.PlainDateTime.from(String(row['ends_at']))
          if (Temporal.Instant.compare(pragueInstant(endsAt), at) <= 0) return null

          let earlier = cancelAttemptOf(row)
          /* Compared as stored, to the millisecond. */
          let isLater = earlier === null || stamp(at) > stamp(earlier.sentAt)
          let sentAt = isLater ? at : earlier!.sentAt.add({ milliseconds: 1 })
          await db.exec(
            sql`UPDATE calendar_events
              SET delete_sent_at = ${stamp(sentAt)}, delete_failed_at = NULL
              WHERE meeting_key = ${key} AND event_id = ${eventId}`,
          )
          return { earlier, sentAt }
        }),
      )
    },

    forgetFailed({ eventId, key }) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`UPDATE calendar_events SET delete_sent_at = NULL, delete_failed_at = NULL
            WHERE meeting_key = ${key} AND event_id = ${eventId} AND deleted_at IS NULL
              AND delete_failed_at IS NOT NULL`,
        )
      })
    },

    markFailed({ at, eventId, key, sentAt }) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`UPDATE calendar_events SET delete_failed_at = ${stamp(at)}
            WHERE meeting_key = ${key} AND event_id = ${eventId} AND deleted_at IS NULL
              AND delete_sent_at = ${stamp(sentAt)} AND ${DELETE_PENDING}`,
        )
      })
    },

    restore({ earlier, eventId, key, sentAt }) {
      let earlierSent = earlier === null ? null : stamp(earlier.sentAt)
      let earlierFailed = earlier?.failedAt == null ? null : stamp(earlier.failedAt)
      return oneAtATime(database, async () => {
        await database.exec(
          sql`UPDATE calendar_events
            SET delete_sent_at = ${earlierSent}, delete_failed_at = ${earlierFailed}
            WHERE meeting_key = ${key} AND event_id = ${eventId} AND deleted_at IS NULL
              AND delete_sent_at = ${stamp(sentAt)}`,
        )
      })
    },
  }
}
