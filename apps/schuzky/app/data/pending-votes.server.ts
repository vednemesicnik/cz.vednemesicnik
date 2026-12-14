import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { MAX_INVITEES } from '../domain/public/invitees.ts'
import { type SharedLinkEnd, votingEndOf } from '../domain/shared-link-end.ts'
import { parseStamp, stamp, startOfPragueDay } from '../domain/time.ts'
import type { Limit } from './limits.server.ts'
import {
  hashToken,
  type Meeting,
  newToken,
  newUnusedId,
  type VoteValue,
} from './meetings.server.ts'
import { stateIn } from './meeting-moves.server.ts'
import { confirmationsSince } from './notices.server.ts'
import { findLink } from './open-links.server.ts'

/**
 * A visitor's vote through the open link before it is confirmed (`17c`–`17f`, `security.md`
 * § The open link). Sending the form records a row nobody sees and a notice for the
 * confirmation e-mail, in one transaction with the limits that count them: per address from
 * these rows, replaced ones included, and per meeting from the notices. Only opening the
 * e-mail's link makes the row a vote (`GuestLinkStore.confirm`).
 */

/** One confirmation e-mail per address and meeting every 5 minutes, whatever the address. */
export const CONFIRMATION_ADDRESS_LIMIT: Limit = {
  cap: 1,
  window: Temporal.Duration.from({ minutes: 5 }),
}

/** At most 20 sends an hour from one client IP, counted in `limit_events` as `open-client`. */
export const CONFIRMATION_CLIENT_LIMIT: Limit = {
  cap: 20,
  window: Temporal.Duration.from({ hours: 1 }),
}

/** At most 100 confirmation e-mails a Prague day for one meeting. */
export const CONFIRMATIONS_PER_DAY = 100

/** What the form sent, checked. */
export type PendingBallot = {
  choices: ReadonlyMap<number, VoteValue>
  /** Lower-cased. */
  email: string
  /** Trimmed, NFC. */
  name: string
}

export type SubmitResult =
  | { noticeId: number; pendingId: number; status: 'sent'; token: string }
  /** The link no longer holds, the voting is over or the meeting is full: nothing was written. */
  | { ended: SharedLinkEnd; status: 'ended' }
  /** An e-mail went to this address less than 5 minutes ago; another may go at `freeAt`. */
  | { freeAt: Temporal.Instant; status: 'address-limit' }
  /** The meeting's 100 e-mails of the day are spent. */
  | { status: 'meeting-limit' }

/** A pending vote as the card after the send and _Zadat jinou adresu_ read it. */
export type PendingVote = PendingBallot & {
  id: number
  /** The open link the form was sent through. */
  linkKey: string
  status: 'confirmed' | 'replaced' | 'waiting'
}

export type PendingVoteStore = {
  /** The row `id` of the meeting `meetingKey`, `null` for none. */
  find(id: number, meetingKey: string): Promise<PendingVote | null>
  /**
   * _Poslat znovu_ (`17e`): the row sent again as a new one, which replaces it, with a new link
   * and the same limits. `null` for no such row, or a confirmed one.
   */
  resend(change: {
    at: Temporal.Instant
    id: number
    meeting: Meeting
  }): Promise<SubmitResult | null>
  /**
   * The form's send: in one transaction, the refusals, the limits, the address's earlier rows of
   * the meeting replaced (and `replacing`, the row the browser sent before, for _Zadat jinou
   * adresu_), the new row and its notice. The token exists only in the answer.
   */
  submit(send: {
    at: Temporal.Instant
    ballot: PendingBallot
    linkKey: string
    meeting: Meeting
    replacing?: number
  }): Promise<SubmitResult>
}

function choicesJson(choices: ReadonlyMap<number, VoteValue>): string {
  return JSON.stringify(Object.fromEntries(choices))
}

/** The stored choices, whatever does not read as one left out. */
export function parseChoices(value: unknown): Map<number, VoteValue> {
  let choices = new Map<number, VoteValue>()
  let parsed: unknown
  try {
    parsed = JSON.parse(String(value))
  } catch {
    return choices
  }
  if (typeof parsed !== 'object' || parsed === null) return choices
  for (let [slot, choice] of Object.entries(parsed)) {
    if (/^\d{1,15}$/.test(slot) && (choice === 'yes' || choice === 'maybe' || choice === 'no')) {
      choices.set(Number(slot), choice)
    }
  }
  return choices
}

/**
 * Why the meeting takes no vote through `linkKey` now, read inside the caller's transaction, or
 * `null` while it does.
 */
async function endOf(
  db: Database,
  meeting: Meeting,
  linkKey: string,
  at: Temporal.Instant,
): Promise<SharedLinkEnd | null> {
  let state = await stateIn(db, meeting.key, at)
  let votingEnd = votingEndOf(meeting, state ?? meeting.state, at)
  if (votingEnd !== null) return votingEnd
  let link = await findLink(db, meeting.key, linkKey)
  if (link === null) return { reason: 'off' }
  if (link.status !== 'open') return { reason: link.status }
  return null
}

export function createPendingVoteStore(database: Database): PendingVoteStore {
  async function submitIn(
    db: Database,
    { at, ballot, linkKey, meeting, replacing }: Parameters<PendingVoteStore['submit']>[0],
  ): Promise<SubmitResult> {
    let ended = await endOf(db, meeting, linkKey, at)
    if (ended !== null) return { ended, status: 'ended' }
    /* Full for every address, invited or not, so the answer tells nobody who is (`17c`). */
    let counted = await db.exec(
      sql`SELECT COUNT(*) AS n FROM invitees WHERE meeting_key = ${meeting.key}`,
    )
    if (Number(counted.rows?.[0]?.['n'] ?? 0) >= MAX_INVITEES) {
      return { ended: { reason: 'full' }, status: 'ended' }
    }

    let since = at.subtract(CONFIRMATION_ADDRESS_LIMIT.window)
    let recent = await db.exec(
      sql`SELECT pending_votes.created_at FROM pending_votes
        JOIN open_links ON open_links.id = pending_votes.open_link_id
        WHERE open_links.meeting_key = ${meeting.key} AND pending_votes.email = ${ballot.email}
          AND pending_votes.created_at > ${stamp(since)}
        ORDER BY pending_votes.created_at`,
    )
    let rows = recent.rows ?? []
    if (rows.length >= CONFIRMATION_ADDRESS_LIMIT.cap) {
      let oldest = parseStamp(rows[rows.length - CONFIRMATION_ADDRESS_LIMIT.cap]?.['created_at'])
      return {
        freeAt: (oldest ?? at).add(CONFIRMATION_ADDRESS_LIMIT.window),
        status: 'address-limit',
      }
    }
    if (
      (await confirmationsSince(db, meeting.key, startOfPragueDay(at))) >= CONFIRMATIONS_PER_DAY
    ) {
      return { status: 'meeting-limit' }
    }

    let link = await findLink(db, meeting.key, linkKey)
    if (link === null) return { ended: { reason: 'off' }, status: 'ended' }
    await db.exec(
      sql`UPDATE pending_votes SET replaced_at = ${stamp(at)}
        WHERE replaced_at IS NULL AND confirmed_at IS NULL
          AND open_link_id IN (SELECT id FROM open_links WHERE meeting_key = ${meeting.key})
          AND (email = ${ballot.email} OR id = ${replacing ?? 0})`,
    )
    let token = newToken()
    let inserted = await db.exec(
      sql`INSERT INTO pending_votes (id, open_link_id, email, name, choices, token_hash,
          created_at)
        VALUES (${newUnusedId()}, ${link.id}, ${ballot.email}, ${ballot.name},
          ${choicesJson(ballot.choices)}, ${hashToken(token)}, ${stamp(at)})
        RETURNING id`,
    )
    let notice = await db.exec(
      sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status, created_at)
        VALUES (${meeting.key}, NULL, ${meeting.organiser}, 'vote-confirmation', 'pending',
          ${stamp(at)})
        RETURNING id`,
    )
    return {
      noticeId: Number(notice.rows?.[0]?.['id']),
      pendingId: Number(inserted.rows?.[0]?.['id']),
      status: 'sent',
      token,
    }
  }

  async function findIn(db: Database, id: number, meetingKey: string): Promise<PendingVote | null> {
    let found = await db.exec(
      sql`SELECT pending_votes.*, open_links.key AS link_key FROM pending_votes
        JOIN open_links ON open_links.id = pending_votes.open_link_id
        WHERE pending_votes.id = ${id} AND open_links.meeting_key = ${meetingKey}`,
    )
    let row = found.rows?.[0]
    if (row === undefined) return null
    return {
      choices: parseChoices(row['choices']),
      email: String(row['email']),
      id,
      linkKey: String(row['link_key']),
      name: String(row['name']),
      status:
        row['confirmed_at'] !== null
          ? 'confirmed'
          : row['replaced_at'] !== null
            ? 'replaced'
            : 'waiting',
    }
  }

  return {
    find(id, meetingKey) {
      return findIn(database, id, meetingKey)
    },

    resend({ at, id, meeting }) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let pending = await findIn(db, id, meeting.key)
          /* A confirmed vote may have changed since: its old choices are never mailed again. */
          if (pending === null || pending.status === 'confirmed') return null
          return submitIn(db, {
            at,
            ballot: pending,
            linkKey: pending.linkKey,
            meeting,
            replacing: pending.id,
          })
        }),
      )
    },

    submit(send) {
      return oneAtATime(database, () => database.transaction((db) => submitIn(db, send)))
    },
  }
}
