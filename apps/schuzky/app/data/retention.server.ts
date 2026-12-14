import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { pragueDate, pragueInstant, pragueWallClock, stamp } from '../domain/time.ts'
import { effectiveState } from './meeting-moves.server.ts'
import { CONFIRMATION_ADDRESS_LIMIT } from './pending-votes.server.ts'

/** How long a meeting is kept after it ended or was cancelled (`product.md` § Retention). */
const KEPT_MONTHS = 12

/**
 * Deletes what the app promised not to keep (`security.md` § Personal data), in one transaction;
 * each condition stands in its `DELETE`, so nothing is deleted by a list read before.
 *
 * - A meeting that took place or was cancelled 12 months ago, with everything of its own: the
 *   dates, the invitees, the votes, the links, the notices and the event's row go with it.
 * - Everybody no meeting invites any more, with their name.
 * - A vote through the open link that can no longer be confirmed: replaced by a newer one, sent
 *   through a link turned off, or left behind when voting ended. It stays as long as the limit per
 *   address counts it.
 */
export function deleteExpired(database: Database, at: Temporal.Instant): Promise<void> {
  let before = pragueWallClock(at).subtract({ months: KEPT_MONTHS })
  let endedBefore = before.toString({ smallestUnit: 'minute' })
  return oneAtATime(database, () =>
    database.transaction(async (db) => {
      await db.exec(
        sql`DELETE FROM meetings
          WHERE (state = 'cancelled' AND cancelled_at <= ${stamp(pragueInstant(before))})
            OR (state = 'past' AND EXISTS (
              SELECT 1 FROM calendar_events
              WHERE calendar_events.meeting_key = meetings.key
                AND calendar_events.status = 'created' AND calendar_events.deleted_at IS NULL
                AND calendar_events.ends_at <= ${endedBefore}))`,
      )
      await db.exec(
        sql`DELETE FROM people
          WHERE NOT EXISTS (SELECT 1 FROM invitees WHERE invitees.email = people.email)`,
      )
      await db.exec(
        sql`DELETE FROM pending_votes
          WHERE confirmed_at IS NULL
            AND created_at <= ${stamp(at.subtract(CONFIRMATION_ADDRESS_LIMIT.window))}
            AND (replaced_at IS NOT NULL OR EXISTS (
              SELECT 1 FROM open_links JOIN meetings ON meetings.key = open_links.meeting_key
              WHERE open_links.id = pending_votes.open_link_id
                AND (open_links.revoked_at IS NOT NULL
                  OR ${effectiveState(pragueDate(at))} <> 'voting')))`,
      )
    }),
  )
}
