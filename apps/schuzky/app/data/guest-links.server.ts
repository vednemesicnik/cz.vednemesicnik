import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { guestLinkEnd, type LinkEnding } from '../domain/guest-link-end.ts'
import { isOnDomainOf, MAX_INVITEES } from '../domain/public/invitees.ts'
import { type SharedLinkEnd, votingEndOf } from '../domain/shared-link-end.ts'
import { stamp, startOfPragueDay } from '../domain/time.ts'
import {
  hashToken,
  type Meeting,
  newToken,
  NOTICES_PER_DAY,
  type PersonKind,
  writeVote,
} from './meetings.server.ts'
import { stateIn } from './meeting-moves.server.ts'
import { noticesSince } from './notices.server.ts'
import { isReplaced } from './open-links.server.ts'
import { parseChoices } from './pending-votes.server.ts'

/**
 * A guest's way into one meeting (`security.md` § Guests and their links). `resolve` is the one
 * place a token on `/m/{key}/i/{token}`, or in the meeting cookie it leaves, becomes an invitee.
 * A confirmation link of the open link (`17f`) is a personal link too: `confirm`, beside it,
 * records its pending vote on its first opening and leaves the token for `resolve`.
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

/** What opening a confirmation link did (`17f`). */
export type Confirmation =
  /** No pending vote waits on this token: the token is the resolver's to answer. */
  | { status: 'none' }
  /** The vote is recorded and the address is an invitee. */
  | { email: string; kind: PersonKind; status: 'recorded' }
  /**
   * Every date the vote was for has been removed since: the address is an invitee, but no vote is
   * written. `vote-stands` when one they had sent before still has a date.
   */
  | { email: string; kind: PersonKind; status: 'dates-gone' | 'vote-stands' }
  /** A domain address's vote, confirmed before: nothing written, the meeting to sign in to. */
  | { email: string; status: 'domain-again' }
  /** The meeting took no vote through that link any more: nothing written (`17g`). */
  | { ended: SharedLinkEnd; status: 'refused' }
  /** A newer send for the address replaced this one: its link opens nothing (`10c`). */
  | { status: 'replaced' }

export type GuestLinkStore = {
  /**
   * Records the pending vote a confirmation link stands for, on its first opening, in one
   * transaction: the person and the invitee added only when new (a name kept is never
   * overwritten), the vote written in place of any before, the row confirmed and, for a guest,
   * the token kept as their personal link. A token already a personal link answers `none`, so a
   * double click or a scanner racing the person gets the meeting. Only the personal-link handler
   * calls it; the meeting cookie never does, so an invitee removed since is never added back.
   */
  confirm(opening: {
    at: Temporal.Instant
    /** The association's domain, without the `@`. */
    domain: string
    meeting: Meeting
    token: string
  }): Promise<Confirmation>
  /** What a token is worth; it reads and never writes. */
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
    confirm({ at, domain, meeting, token }) {
      if (!TOKEN.test(token)) return Promise.resolve({ status: 'none' })
      let hash = hashToken(token)
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<Confirmation> => {
          let linked = await db.exec(sql`SELECT 1 FROM guest_links WHERE token_hash = ${hash}`)
          if ((linked.rows ?? []).length > 0) return { status: 'none' }
          let found = await db.exec(
            sql`SELECT pending_votes.*, open_links.revoked_at AS link_revoked_at
              FROM pending_votes JOIN open_links ON open_links.id = pending_votes.open_link_id
              WHERE pending_votes.token_hash = ${hash}
                AND open_links.meeting_key = ${meeting.key}`,
          )
          let pending = found.rows?.[0]
          if (pending === undefined) return { status: 'none' }
          let email = String(pending['email'])
          let kind: PersonKind = isOnDomainOf(email, domain) ? 'domain' : 'guest'
          if (pending['confirmed_at'] !== null) {
            /* A guest's link is in `guest_links` once confirmed; a row without it is of somebody
               the meeting does not invite, kept until the next retention, and the resolver
               answers it. */
            return kind === 'domain' ? { email, status: 'domain-again' } : { status: 'none' }
          }

          let state = await stateIn(db, meeting.key, at)
          let votingEnd = votingEndOf(meeting, state ?? meeting.state, at)
          if (votingEnd !== null) return { ended: votingEnd, status: 'refused' }
          let linkId = Number(pending['open_link_id'])
          if (pending['link_revoked_at'] !== null) {
            let isNewer = await isReplaced(db, meeting.key, linkId)
            return { ended: { reason: isNewer ? 'replaced' : 'off' }, status: 'refused' }
          }
          if (pending['replaced_at'] !== null) return { status: 'replaced' }

          let invited = await db.exec(
            sql`SELECT id FROM invitees WHERE meeting_key = ${meeting.key} AND email = ${email}`,
          )
          let inviteeId = invited.rows?.[0]?.['id']
          if (inviteeId === undefined) {
            let counted = await db.exec(
              sql`SELECT COUNT(*) AS n FROM invitees WHERE meeting_key = ${meeting.key}`,
            )
            if (Number(counted.rows?.[0]?.['n'] ?? 0) >= MAX_INVITEES) {
              return { ended: { reason: 'full' }, status: 'refused' }
            }
            await db.exec(
              sql`INSERT INTO people (email, name, kind) VALUES (${email}, ${String(pending['name'])},
                  ${kind})
                ON CONFLICT (email) DO NOTHING`,
            )
            let inserted = await db.exec(
              sql`INSERT INTO invitees (meeting_key, email, arrived_via)
                VALUES (${meeting.key}, ${email}, 'open-link')
                RETURNING id`,
            )
            inviteeId = inserted.rows?.[0]?.['id']
          }
          /* The e-mail never showed the typed name, so a name kept stays; a guest without one, such
             as an invited guest who never voted, takes the typed one. */
          await db.exec(
            sql`UPDATE people SET name = ${String(pending['name'])}
              WHERE email = ${email} AND kind = 'guest' AND name IS NULL`,
          )

          /* The dates removed since the send are skipped; one added since stays without a vote,
             as for anybody. */
          let slots = await db.exec(sql`SELECT id FROM slots WHERE meeting_key = ${meeting.key}`)
          let own = new Set((slots.rows ?? []).map((slot) => Number(slot['id'])))
          let choices = new Map(
            [...parseChoices(pending['choices'])].filter(([slotId]) => own.has(slotId)),
          )
          if (choices.size > 0) await writeVote(db, Number(inviteeId), choices, at)
          await db.exec(
            sql`UPDATE pending_votes SET confirmed_at = ${stamp(at)} WHERE id = ${Number(pending['id'])}`,
          )
          if (kind === 'guest') {
            await db.exec(
              sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
                VALUES (${Number(inviteeId)}, ${hash}, ${stamp(at)})`,
            )
          }
          if (choices.size > 0) return { email, kind, status: 'recorded' }
          let earlier = await db.exec(
            sql`SELECT 1 FROM votes WHERE invitee_id = ${Number(inviteeId)} LIMIT 1`,
          )
          let isStanding = (earlier.rows ?? []).length > 0
          return { email, kind, status: isStanding ? 'vote-stands' : 'dates-gone' }
        }),
      )
    },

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
