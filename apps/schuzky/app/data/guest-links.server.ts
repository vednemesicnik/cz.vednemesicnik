import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { guestLinkEnd, type LinkEnding } from '../domain/guest-link-end.ts'
import { stamp, startOfPragueDay } from '../domain/time.ts'
import { hashToken, type Meeting, newToken, NOTICES_PER_DAY } from './meetings.server.ts'
import { noticesSince } from './notices.server.ts'

/**
 * A guest's way into one meeting (`security.md` § Guests and their links). `resolve` is the one
 * place a token on `/m/{key}/i/{token}`, or in the meeting cookie it leaves, becomes an invitee;
 * a second kind of token joins it there (#1371).
 */

/** What a token is worth in one meeting at one moment. */
export type GuestAccess =
  | { email: string; endsAt: Temporal.Instant; inviteeId: number; status: 'open' }
  /** A newer link of the same invitee replaced it. */
  | { status: 'revoked' }
  | { ending: LinkEnding; status: 'ended' }
  /** Not a link of this meeting: mistyped, made up or another meeting's. */
  | { status: 'unknown' }

export type ReplaceResult =
  | { inviteeId: number; noticeId: number; status: 'replaced'; token: string }
  /** The address is no guest of the meeting: nothing is sent, and nobody is told. */
  | { status: 'not-invited' }
  /** The meeting's links no longer hold, so a new one would open nothing. */
  | { status: 'ended' }
  /** The guest had their link sent again `LINK_AGAIN_PER_DAY` times in the last 24 hours. */
  | { status: 'link-cap' }
  /** The organiser's e-mails of the day are spent (`security.md` § The app as a mailer). */
  | { status: 'notice-cap' }

/**
 * How many times a day one guest's link is sent again, so that whoever knows a meeting and an
 * address cannot spend the organiser's e-mails of the day nor fill the guest's inbox.
 */
export const LINK_AGAIN_PER_DAY = 3

export type GuestLinkStore = {
  resolve(meeting: Meeting, token: string, at: Temporal.Instant): Promise<GuestAccess>
  /**
   * _Poslat odkaz znovu_ for `email` in `meeting`: in one transaction, every link of that guest
   * revoked, a new one stored and its `link-again` e-mail counted against the organiser's day.
   * The token exists only in the answer; the caller sends it after the commit.
   */
  replace(change: { at: Temporal.Instant; email: string; meeting: Meeting }): Promise<ReplaceResult>
}

/* 32 random bytes as base64url, which is 43 characters. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/

export function createGuestLinkStore(database: Database): GuestLinkStore {
  return {
    async resolve(meeting, token, at) {
      if (!TOKEN.test(token)) return { status: 'unknown' }
      let found = await database.exec(
        sql`SELECT guest_links.revoked_at, invitees.id, invitees.email
          FROM guest_links JOIN invitees ON invitees.id = guest_links.invitee_id
          WHERE guest_links.token_hash = ${hashToken(token)}
            AND invitees.meeting_key = ${meeting.key}`,
      )
      let row = found.rows?.[0]
      if (row === undefined) return { status: 'unknown' }

      /* An ended meeting says so whichever of its links is opened: a newer link would not open
         it either. */
      let end = guestLinkEnd(meeting, at)
      if (end.status === 'ended') return { ending: end.ending, status: 'ended' }
      if (row['revoked_at'] !== null) return { status: 'revoked' }
      return {
        email: String(row['email']),
        endsAt: end.endsAt,
        inviteeId: Number(row['id']),
        status: 'open',
      }
    },

    replace({ at, email, meeting }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<ReplaceResult> => {
          let found = await db.exec(
            sql`SELECT invitees.id FROM invitees JOIN people ON people.email = invitees.email
              WHERE invitees.meeting_key = ${meeting.key} AND invitees.email = ${email}
                AND people.kind = 'guest'`,
          )
          let invitee = found.rows?.[0]
          if (invitee === undefined) return { status: 'not-invited' }
          if (guestLinkEnd(meeting, at).status === 'ended') return { status: 'ended' }
          let inviteeId = Number(invitee['id'])
          let again = await db.exec(
            sql`SELECT COUNT(*) AS count FROM notices
              WHERE invitee_id = ${inviteeId} AND kind = 'link-again'
                AND created_at > ${stamp(at.subtract({ hours: 24 }))}`,
          )
          if (Number(again.rows?.[0]?.['count'] ?? 0) >= LINK_AGAIN_PER_DAY) {
            return { status: 'link-cap' }
          }
          let sent = await noticesSince(db, meeting.organiser, startOfPragueDay(at))
          if (sent >= NOTICES_PER_DAY) return { status: 'notice-cap' }

          let token = newToken()
          await db.exec(
            sql`UPDATE guest_links SET revoked_at = ${stamp(at)}
              WHERE invitee_id = ${inviteeId} AND revoked_at IS NULL`,
          )
          await db.exec(
            sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
              VALUES (${inviteeId}, ${hashToken(token)}, ${stamp(at)})`,
          )
          let notice = await db.exec(
            sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status,
                created_at)
              VALUES (${meeting.key}, ${inviteeId}, ${meeting.organiser}, 'link-again',
                'pending', ${stamp(at)})
              RETURNING id`,
          )
          return {
            inviteeId,
            noticeId: Number(notice.rows?.[0]?.['id']),
            status: 'replaced',
            token,
          }
        }),
      )
    },
  }
}
