import type { Database } from 'remix/data-table'
import { and, eq, gt, isNull } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { guestLinkEnd, type LinkEnding } from '../domain/guest-link-end.ts'
import { isOnDomainOf, MAX_INVITEES } from '../domain/public/invitees.ts'
import { type SharedLinkEnd, votingEndOf } from '../domain/shared-link-end.ts'
import { stamp, startOfPragueDay } from '../domain/time.ts'
import {
  hashToken,
  insertGuestLink,
  type Meeting,
  newToken,
  NOTICES_PER_DAY,
  type PersonKind,
  writeVote,
} from './meetings.server.ts'
import { stateIn } from './meeting-moves.server.ts'
import { insertNotice, noticesSince } from './notices.server.ts'
import { isReplaced } from './open-links.server.ts'
import { parseChoices } from './pending-votes.server.ts'
import {
  guestLinks,
  invitees,
  notices,
  openLinks,
  pendingVotes,
  invitedPeople,
  votes,
} from './schema.generated.ts'
import { slotsOf } from './slots.server.ts'

/**
 * A guest's way into one meeting (`security.md` § Guests and their links). `resolve` is the one
 * place a token on `/m/{key}/i/{token}`, or in the meeting cookie it leaves, becomes an invitee.
 * A confirmation link of the open link (`17f`) is a personal link too: `confirm`, beside it,
 * records its pending vote on its first opening and leaves the token for `resolve`.
 */

/** What a token is worth in one meeting at one moment. */
export type GuestAccess =
  | { email: string; endsAt: Temporal.Instant; inviteeId: string; status: 'open' }
  /** A newer link of the same invitee replaced it. */
  | { status: 'revoked' }
  | { ending: LinkEnding; status: 'ended' }
  /** Not a link of this meeting: mistyped, made up or another meeting's. */
  | { status: 'unknown' }

export type ReplaceResult =
  | { inviteeId: string; mailKey: string; noticeId: string; status: 'replaced'; token: string }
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
        database.transaction(async (transaction): Promise<Confirmation> => {
          let linked = await transaction.findOne(guestLinks, { where: { token_hash: hash } })
          if (linked !== null) return { status: 'none' }
          let pending = await transaction.findOne(pendingVotes, { where: { token_hash: hash } })
          if (pending === null) return { status: 'none' }
          let link = await transaction.find(openLinks, pending.open_link_id)
          if (link?.meeting_key !== meeting.key) return { status: 'none' }
          let { email, name } = pending
          let kind: PersonKind = isOnDomainOf(email, domain) ? 'domain' : 'guest'
          if (pending.confirmed_at !== null) {
            /* A guest's link is in `guest_links` once confirmed; a row without it is of somebody
               the meeting does not invite, kept until the next retention, and the resolver
               answers it. */
            return kind === 'domain' ? { email, status: 'domain-again' } : { status: 'none' }
          }

          let state = await stateIn(transaction, meeting.key, at)
          let votingEnd = votingEndOf(meeting, state ?? meeting.state, at)
          if (votingEnd !== null) return { ended: votingEnd, status: 'refused' }
          if (link.revoked_at !== null) {
            let isNewer = await isReplaced(transaction, meeting.key, link.id)
            return { ended: { reason: isNewer ? 'replaced' : 'off' }, status: 'refused' }
          }
          if (pending.replaced_at !== null) return { status: 'replaced' }

          let invited = await transaction.findMany(invitees, {
            where: { meeting_key: meeting.key },
          })
          let inviteeId = invited.find((invitee) => invitee.email === email)?.id
          if (inviteeId === undefined) {
            if (invited.length >= MAX_INVITEES) {
              return { ended: { reason: 'full' }, status: 'refused' }
            }
            await transaction
              .query(invitedPeople)
              .upsert({ email, kind, name }, { conflictTarget: ['email'], update: {} })
            inviteeId = newRowId()
            await transaction.create(invitees, {
              arrived_via: 'open-link',
              email,
              id: inviteeId,
              meeting_key: meeting.key,
            })
          }
          /* The e-mail never showed the typed name, so a name kept stays; a guest without one, such
             as an invited guest who never voted, takes the typed one. */
          await transaction.updateMany(
            invitedPeople,
            { name },
            {
              where: and(
                eq(invitedPeople.email, email),
                eq(invitedPeople.kind, 'guest'),
                isNull(invitedPeople.name),
              ),
            },
          )

          /* The dates removed since the send are skipped; one added since stays without a vote,
             as for anybody. */
          let own = new Set((await slotsOf(transaction, meeting.key)).map((slot) => slot.id))
          let choices = new Map(
            [...parseChoices(pending.choices)].filter(([slotId]) => own.has(slotId)),
          )
          if (choices.size > 0) await writeVote(transaction, inviteeId, choices, at)
          await transaction.update(pendingVotes, pending.id, { confirmed_at: stamp(at) })
          if (kind === 'guest') await insertGuestLink(transaction, inviteeId, token, at)
          if (choices.size > 0) return { email, kind, status: 'recorded' }
          let earlier = await transaction.findOne(votes, { where: { invitee_id: inviteeId } })
          return { email, kind, status: earlier === null ? 'dates-gone' : 'vote-stands' }
        }),
      )
    },

    async resolve(meeting, token, at) {
      if (!TOKEN.test(token)) return { status: 'unknown' }
      let link = await database.findOne(guestLinks, { where: { token_hash: hashToken(token) } })
      if (link === null) return { status: 'unknown' }
      let invitee = await database.find(invitees, link.invitee_id)
      if (invitee?.meeting_key !== meeting.key) return { status: 'unknown' }

      /* An ended meeting says so whichever of its links is opened: a newer link would not open
         it either. */
      let end = guestLinkEnd(meeting, at)
      if (end.status === 'ended') return { ending: end.ending, status: 'ended' }
      if (link.revoked_at !== null) return { status: 'revoked' }
      return { email: invitee.email, endsAt: end.endsAt, inviteeId: invitee.id, status: 'open' }
    },

    replace({ at, email, meeting }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ReplaceResult> => {
          let invitee = await transaction.findOne(invitees, {
            where: { email, meeting_key: meeting.key },
          })
          let person = await transaction.find(invitedPeople, { email })
          if (invitee === null || person?.kind !== 'guest') return { status: 'not-invited' }
          if (guestLinkEnd(meeting, at).status === 'ended') return { status: 'ended' }
          let inviteeId = invitee.id
          let again = await transaction.count(notices, {
            where: and(
              eq(notices.invitee_id, inviteeId),
              eq(notices.kind, 'link-again'),
              gt(notices.created_at, stamp(at.subtract({ hours: 24 }))),
            ),
          })
          if (again >= LINK_AGAIN_PER_DAY) return { status: 'link-cap' }
          let sent = await noticesSince(transaction, meeting.organiser, startOfPragueDay(at))
          if (sent >= NOTICES_PER_DAY) return { status: 'notice-cap' }

          let token = newToken()
          await transaction.updateMany(
            guestLinks,
            { revoked_at: stamp(at) },
            { where: and(eq(guestLinks.invitee_id, inviteeId), isNull(guestLinks.revoked_at)) },
          )
          await insertGuestLink(transaction, inviteeId, token, at)
          let notice = await insertNotice(transaction, {
            at,
            inviteeId,
            kind: 'link-again',
            meetingKey: meeting.key,
            organiser: meeting.organiser,
          })
          return { inviteeId, ...notice, status: 'replaced', token }
        }),
      )
    },
  }
}
