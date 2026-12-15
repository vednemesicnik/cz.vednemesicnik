import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { cancelsOn, warnsOn } from '../domain/abandonment.ts'
import { pragueDate, pragueInstant, stamp, startOfPragueDay } from '../domain/time.ts'
import { type AttemptSent, dropAttempt, hasLiveEvent } from './calendar-events.server.ts'
import { DELETE_PENDING } from './event-delete.server.ts'
import { effectiveState, move, stateIn } from './meeting-moves.server.ts'
import { readTimedMeeting } from './timed-meeting.server.ts'

/**
 * The two ends a meeting comes to by time (`product.md` § Meeting states): _Proběhlo_ after its
 * event, _Zrušeno_ when nobody confirmed a date. Each is one transaction that reads everything
 * again, so a meeting that changed since the job looked stays as it is.
 */

export type MeetingClosingStore = {
  /**
   * Cancels a meeting without a date whose 14 days are over, only with its organiser warned on an
   * earlier day (`cancellation-warning`, sent) and with no event or attempt but `dropping`. Nobody
   * gets an e-mail. Whether it was cancelled.
   */
  cancelAbandoned(change: {
    at: Temporal.Instant
    /** The attempt to confirm that `settle` found to have come to nothing. */
    dropping: AttemptSent | null
    key: string
  }): Promise<boolean>
  /**
   * Moves a confirmed meeting to _Proběhlo_ once its event, as last read, has ended; not while the
   * organiser's delete of the event waits for its answer. Whether it moved.
   */
  closePast(change: { at: Temporal.Instant; key: string }): Promise<boolean>
  /** The meetings whose time has come as far as the database knows, the longest due first. */
  due(at: Temporal.Instant): Promise<{ abandoned: string[]; past: string[] }>
}

/**
 * Whether the organiser was told on a day before that of `at` that the meeting will be cancelled,
 * counted for its present dates: a warning before dates that came later does not hold.
 */
async function isWarned(
  db: Database,
  key: string,
  since: Temporal.PlainDate,
  at: Temporal.Instant,
): Promise<boolean> {
  let found = await db.exec(
    sql`SELECT 1 FROM notices
      WHERE meeting_key = ${key} AND kind = 'cancellation-warning' AND status = 'sent'
        AND created_at >= ${stamp(pragueInstant(since.toPlainDateTime()))}
        AND created_at < ${stamp(startOfPragueDay(at))}
      LIMIT 1`,
  )
  return (found.rows ?? []).length > 0
}

/** Whether the app may cancel the meeting at `at`: it waits for its date and its time is over. */
async function isAbandoned(db: Database, key: string, at: Temporal.Instant): Promise<boolean> {
  if ((await stateIn(db, key, at)) !== 'pick') return false
  let meeting = await readTimedMeeting(db, key)
  if (meeting === null) return false
  if (Temporal.PlainDate.compare(pragueDate(at), cancelsOn(meeting)) < 0) return false
  return isWarned(db, key, warnsOn(meeting), at)
}

function hasEnded(endsAt: unknown, at: Temporal.Instant): boolean {
  let end = Temporal.PlainDateTime.from(String(endsAt))
  return Temporal.Instant.compare(pragueInstant(end), at) <= 0
}

export function createMeetingClosingStore(database: Database): MeetingClosingStore {
  return {
    cancelAbandoned({ at, dropping, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAbandoned(db, key, at))) return false
          if (await hasLiveEvent(db, key, dropping)) return false
          if (dropping !== null) await dropAttempt(db, key, dropping)
          return move(
            db,
            key,
            'cancelled',
            at,
            sql`, cancelled_at = ${stamp(at)}, is_abandoned = 1`,
          )
        }),
      )
    },

    closePast({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let found = await db.exec(
            sql`SELECT ends_at FROM calendar_events
              WHERE meeting_key = ${key} AND status = 'created' AND deleted_at IS NULL
                AND NOT ${DELETE_PENDING}`,
          )
          let row = found.rows?.[0]
          if (row === undefined || !hasEnded(row['ends_at'], at)) return false
          return move(db, key, 'past', at)
        }),
      )
    },

    async due(at) {
      let confirmed = await database.exec(
        sql`SELECT meetings.key, calendar_events.ends_at FROM meetings
          JOIN calendar_events ON calendar_events.meeting_key = meetings.key
          WHERE meetings.state = 'confirmed' AND calendar_events.status = 'created'
            AND calendar_events.deleted_at IS NULL
          ORDER BY calendar_events.ends_at, meetings.key`,
      )
      let waiting = await database.exec(
        sql`SELECT key FROM meetings WHERE ${effectiveState(pragueDate(at))} = 'pick'
          ORDER BY deadline, key`,
      )
      let abandoned: string[] = []
      for (let row of waiting.rows ?? []) {
        let key = String(row['key'])
        if (await isAbandoned(database, key, at)) abandoned.push(key)
      }
      return {
        abandoned,
        past: (confirmed.rows ?? [])
          .filter((row) => hasEnded(row['ends_at'], at))
          .map((row) => String(row['key'])),
      }
    },
  }
}
