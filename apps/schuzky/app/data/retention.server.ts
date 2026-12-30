import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { EventReference } from '../calendar/calendar.server.ts'
import { MEETING_STATES } from '../domain/meeting-state.ts'
import { pragueDate, pragueInstant, pragueWallClock, stamp } from '../domain/time.ts'
import { effectiveState } from './meeting-moves.server.ts'

/** How long a meeting is kept after it ended or was cancelled (`product.md` § Retention). */
const KEPT_MONTHS = 12

/**
 * How long the retention leaves an unconfirmed vote at least: its link is what tells a visitor who
 * opens the e-mail late that the vote did not count (`17g`), and the limit per address counts the
 * row.
 */
const PENDING_VOTE_KEPT = Temporal.Duration.from({ hours: 7 * 24 })

/**
 * Whether a meeting took place or was cancelled 12 months before `at`: cancelled by then, or past
 * with its live event ended by then on the Prague clock. Never one created since, whatever date its
 * event was given in the calendar.
 */
function isExpired(at: Temporal.Instant): ReturnType<typeof sql> {
  let before = pragueWallClock(at).subtract({ months: KEPT_MONTHS })
  let beforeStamp = stamp(pragueInstant(before))
  return sql`((meetings.state = 'cancelled' AND meetings.cancelled_at <= ${beforeStamp})
    OR (meetings.state = 'past' AND meetings.created_at <= ${beforeStamp} AND EXISTS (
      SELECT 1 FROM calendar_events
      WHERE calendar_events.meeting_key = meetings.key
        AND calendar_events.status = 'created' AND calendar_events.deleted_at IS NULL
        AND calendar_events.ends_at <= ${before.toString({ smallestUnit: 'minute' })})))`
}

/**
 * A meeting the retention deletes, and its event in the calendar: a past meeting's is stripped of
 * its guests from outside the domain first, a cancelled one's deleted.
 */
export type ExpiredEvent = { isCancelled: boolean; key: string; reference: EventReference }

/**
 * The meetings due for deletion whose event is still in the calendar, by key: the retention
 * strips or deletes each event before the meeting (`deleteExpiredMeeting`), so no guest's address
 * outlives its meeting there.
 */
export async function expiredEvents(
  database: Database,
  at: Temporal.Instant,
): Promise<ExpiredEvent[]> {
  let found = await database.exec(
    sql`SELECT meetings.key, meetings.state, calendar_events.calendar_id, calendar_events.event_id
      FROM meetings
      JOIN calendar_events ON calendar_events.meeting_key = meetings.key
        AND calendar_events.status = 'created' AND calendar_events.deleted_at IS NULL
      WHERE ${isExpired(at)}
      ORDER BY meetings.key`,
  )
  return (found.rows ?? []).map((row) => {
    let expired = readRow('meetings', row)
    return {
      isCancelled: expired.oneOf('state', MEETING_STATES) === 'cancelled',
      key: expired.text('key'),
      reference: {
        calendarId: expired.optionalText('calendar_id') ?? '',
        eventId: expired.text('event_id'),
      },
    }
  })
}

/**
 * Deletes meeting `key` with everything of its own once its event `eventId` is stripped or gone
 * from the calendar, as long as the meeting is still due and that event is still its live one.
 */
export function deleteExpiredMeeting(
  database: Database,
  { at, eventId, key }: { at: Temporal.Instant; eventId: string; key: string },
): Promise<void> {
  return oneAtATime(database, async () => {
    await database.exec(
      sql`DELETE FROM meetings
        WHERE key = ${key} AND ${isExpired(at)} AND EXISTS (
          SELECT 1 FROM calendar_events
          WHERE calendar_events.meeting_key = meetings.key AND calendar_events.event_id = ${eventId}
            AND calendar_events.status = 'created' AND calendar_events.deleted_at IS NULL)`,
    )
  })
}

/**
 * Deletes what the app promised not to keep (`security.md` § Personal data), in one transaction;
 * each condition stands in its `DELETE`, so nothing is deleted by a list read before.
 *
 * - A meeting that took place or was cancelled 12 months ago and has no event in the calendar any
 *   more, with everything of its own: the dates, the invitees, the votes, the links, the notices
 *   and the event's rows go with it. One whose event is there waits for `deleteExpiredMeeting`.
 * - Everybody no meeting invites any more, with their name.
 * - A vote through the open link that can no longer be confirmed, a week after it was sent:
 *   replaced by a newer one, sent through a link turned off, or left behind when voting ended with
 *   no date ahead to extend it for.
 * - A confirmed vote through the open link whose address the meeting does not invite.
 */
export function deleteExpired(database: Database, at: Temporal.Instant): Promise<void> {
  let today = pragueDate(at)
  return oneAtATime(database, () =>
    database.transaction(async (transaction) => {
      await transaction.exec(
        sql`DELETE FROM meetings
          WHERE ${isExpired(at)} AND NOT EXISTS (
            SELECT 1 FROM calendar_events
            WHERE calendar_events.meeting_key = meetings.key
              AND calendar_events.deleted_at IS NULL)`,
      )
      await transaction.exec(
        sql`DELETE FROM invited_people
          WHERE NOT EXISTS (SELECT 1 FROM invitees WHERE invitees.email = invited_people.email)`,
      )
      await transaction.exec(
        sql`DELETE FROM pending_votes
          WHERE confirmed_at IS NULL
            AND created_at <= ${stamp(at.subtract(PENDING_VOTE_KEPT))}
            AND (replaced_at IS NOT NULL OR EXISTS (
              SELECT 1 FROM open_links JOIN meetings ON meetings.key = open_links.meeting_key
              WHERE open_links.id = pending_votes.open_link_id
                AND (open_links.revoked_at IS NOT NULL
                  OR ${effectiveState(today)} NOT IN ('voting', 'pick')
                  OR (${effectiveState(today)} = 'pick' AND NOT EXISTS (
                    SELECT 1 FROM slots WHERE slots.meeting_key = meetings.key
                      AND date(slots.starts_at) > ${today.toString()})))))`,
      )
      await transaction.exec(
        sql`DELETE FROM pending_votes
          WHERE confirmed_at IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM open_links JOIN invitees ON invitees.meeting_key = open_links.meeting_key
            WHERE open_links.id = pending_votes.open_link_id
              AND invitees.email = pending_votes.email)`,
      )
    }),
  )
}
