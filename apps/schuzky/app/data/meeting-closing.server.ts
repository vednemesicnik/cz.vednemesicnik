import type { Database } from 'remix/data-table'
import { and, eq, gte, isNull, lt } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { cancelsOn, warnsOn } from '../domain/abandonment.ts'
import { pragueDate, pragueInstant, stamp, startOfPragueDay } from '../domain/time.ts'
import { type AttemptSent, dropAttempt, hasLiveEvent } from './calendar-events.server.ts'
import { NO_DELETE_PENDING } from './event-delete.server.ts'
import { isReadAs, move, stateIn } from './meeting-moves.server.ts'
import { calendarEvents, meetings, notices } from './schema.generated.ts'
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
  database: Database,
  key: string,
  since: Temporal.PlainDate,
  at: Temporal.Instant,
): Promise<boolean> {
  let warning = await database.findOne(notices, {
    where: and(
      eq(notices.meeting_key, key),
      eq(notices.kind, 'cancellation-warning'),
      eq(notices.status, 'sent'),
      gte(notices.created_at, stamp(pragueInstant(since.toPlainDateTime()))),
      lt(notices.created_at, stamp(startOfPragueDay(at))),
    ),
  })
  return warning !== null
}

/** Whether the app may cancel the meeting at `at`: it waits for its date and its time is over. */
async function isAbandoned(
  database: Database,
  key: string,
  at: Temporal.Instant,
): Promise<boolean> {
  if ((await stateIn(database, key, at)) !== 'pick') return false
  let meeting = await readTimedMeeting(database, key)
  if (meeting === null) return false
  if (Temporal.PlainDate.compare(pragueDate(at), cancelsOn(meeting)) < 0) return false
  return isWarned(database, key, warnsOn(meeting), at)
}

/** @param endsAt The event's end as stored, on the Prague wall clock. */
function hasEnded(endsAt: string, at: Temporal.Instant): boolean {
  let end = Temporal.PlainDateTime.from(endsAt)
  return Temporal.Instant.compare(pragueInstant(end), at) <= 0
}

export function createMeetingClosingStore(database: Database): MeetingClosingStore {
  return {
    cancelAbandoned({ at, dropping, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAbandoned(transaction, key, at))) return false
          if (await hasLiveEvent(transaction, key, dropping)) return false
          if (dropping !== null) await dropAttempt(transaction, key, dropping)
          return move(transaction, key, 'cancelled', at, {
            cancelled_at: stamp(at),
            is_abandoned: true,
          })
        }),
      )
    },

    closePast({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let event = await transaction.findOne(calendarEvents, {
            where: and(
              eq(calendarEvents.meeting_key, key),
              eq(calendarEvents.status, 'created'),
              isNull(calendarEvents.deleted_at),
              NO_DELETE_PENDING,
            ),
          })
          if (event === null || !hasEnded(event.ends_at, at)) return false
          return move(transaction, key, 'past', at)
        }),
      )
    },

    async due(at) {
      let confirmed = await database
        .query(meetings)
        .join(calendarEvents, eq(calendarEvents.meeting_key, meetings.key))
        .where(
          and(
            eq(meetings.state, 'confirmed'),
            eq(calendarEvents.status, 'created'),
            isNull(calendarEvents.deleted_at),
          ),
        )
        .orderBy(calendarEvents.ends_at)
        .orderBy(meetings.key)
        .select({ endsAt: calendarEvents.ends_at, key: meetings.key })
        .all()
      let waiting = await database.findMany(meetings, {
        orderBy: [
          ['deadline', 'asc'],
          ['key', 'asc'],
        ],
        where: isReadAs(['pick'], pragueDate(at)),
      })
      let abandoned: string[] = []
      for (let { key } of waiting) {
        if (await isAbandoned(database, key, at)) abandoned.push(key)
      }
      return {
        abandoned,
        past: confirmed.filter((event) => hasEnded(event.endsAt, at)).map((event) => event.key),
      }
    },
  }
}
