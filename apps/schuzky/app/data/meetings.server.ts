import { createHash, randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import type { MeetingState } from '../domain/meeting-state.ts'
import { parseStamp, pragueDate, stamp, startOfPragueDay } from '../domain/time.ts'
import { effectiveState, stateIn } from './meeting-moves.server.ts'
import { noticesSince } from './notices.server.ts'
import { holdingLink, insertLink, type OpenLink } from './open-links.server.ts'

/**
 * The meetings, their proposed dates and their invitees (`architecture.md` § Data model).
 *
 * A meeting is created in one transaction with everything that has to hold with it: the daily
 * caps of `security.md` § The app as a mailer, counted inside it so two quick saves cannot both
 * slip under them, a guest link for every invitee without a domain account, and one pending
 * notice per invitation, which the cap of e-mails counts before any of them leaves.
 */

/** Meetings an organiser may create in one Prague day. */
export const MEETINGS_PER_DAY = 10

/** E-mails the app may send on one organiser's behalf in one Prague day. */
export const NOTICES_PER_DAY = 300

export type PersonKind = 'domain' | 'guest'

/** _Můžu_, _Když to bude nutné_, _Nemůžu_. */
export type VoteValue = 'maybe' | 'no' | 'yes'

/** One invitee's choice for one proposed date. */
export type Vote = { inviteeId: number; slotId: number; value: VoteValue }

export type VoteResult = 'not-voting' | 'saved' | 'unknown-invitee' | 'unknown-slot'

/** An invitee as a new meeting is created with them. */
export type NewInvitee = {
  email: string
  kind: PersonKind
  /** From the directory for a domain account; a guest's is never set here. */
  name: string | null
  viaGroup: string | null
}

export type NewMeeting = {
  areVotesVisible: boolean
  at: Temporal.Instant
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  hasMeet: boolean
  /** The open link turned on with the meeting (`12a`, `17a`). */
  hasOpenLink: boolean
  /** The organiser first, then everybody else, each once. */
  invitees: readonly NewInvitee[]
  organiser: string
  place: string
  slots: readonly Temporal.PlainDateTime[]
  submissionKey: string
  title: string
}

/** One invitation to send after the meeting is saved. */
export type PendingInvitation = {
  email: string
  inviteeId: number
  isGuest: boolean
  noticeId: number
  /** A guest's personal link token, which exists only here and in their e-mail. */
  token: string | null
}

export type CreateResult =
  | { invitations: PendingInvitation[]; key: string; status: 'created' }
  /** The same form sent again: the meeting the first send saved. */
  | { key: string; status: 'existing' }
  | { status: 'meeting-cap' }
  /** Saving would send more e-mails today than the cap allows; `remaining` still may go. */
  | { remaining: number; status: 'notice-cap' }

/** How an invitee came: invited by the organiser, or through the open link (`17h`). */
export type ArrivedVia = 'invitation' | 'open-link'

export type MeetingInvitee = {
  arrivedVia: ArrivedVia
  email: string
  id: number
  kind: PersonKind
  name: string | null
  viaGroup: string | null
  /** When they last sent their vote; `null` before the first. */
  votedAt: Temporal.Instant | null
}

export type Meeting = {
  areVotesVisible: boolean
  createdAt: Temporal.Instant
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  hasMeet: boolean
  /** The organiser first, then in the order they were invited. */
  invitees: MeetingInvitee[]
  key: string
  /** The open link that holds, `null` while it is off. */
  openLink: OpenLink | null
  organiser: string
  place: string
  slots: { id: number; startsAt: Temporal.PlainDateTime }[]
  state: MeetingState
  title: string
  votes: Vote[]
}

/** A meeting as one person's overview (`11a`) or archive (`11d`) lists it. */
export type MeetingSummary = {
  areVotesVisible: boolean
  createdAt: Temporal.Instant
  deadline: Temporal.PlainDate
  /** Everybody the meeting invites, the organiser and who joined through the open link included. */
  invited: number
  key: string
  /** The latest proposed start, `null` for a meeting without a date. */
  lastSlot: Temporal.PlainDateTime | null
  organiser: string
  /** As the meeting's page names the organiser: the signed-in name, the directory's, the address. */
  organiserName: string
  slots: number
  /** Dates without the viewer's choice since their vote (`13f`); 0 before their first vote. */
  slotsWithoutVote: number
  state: MeetingState
  title: string
  voted: number
  /** When the viewer last sent their vote; `null` before the first. */
  votedAt: Temporal.Instant | null
}

/** The archive's page size (`11d`). */
export const ARCHIVE_PAGE_SIZE = 20

const CURRENT_STATES: readonly MeetingState[] = ['voting', 'pick', 'confirmed']
const ARCHIVED_STATES: readonly MeetingState[] = ['past', 'cancelled']

export type MeetingStore = {
  /** The meetings in the archive that invite `email`, newest first, `ARCHIVE_PAGE_SIZE` a page. */
  archive(
    email: string,
    options: { page: number },
    at: Temporal.Instant,
  ): Promise<{ rows: MeetingSummary[]; total: number }>
  create(meeting: NewMeeting): Promise<CreateResult>
  /**
   * The meetings in Voting, PickDate or Confirmed that invite `email`, the organiser's own
   * included: those still voting before those whose voting ended (`11a`), each by the soonest
   * deadline, then the oldest. The state is the one it is in at `at` (`stateOn`).
   */
  current(email: string, at: Temporal.Instant): Promise<MeetingSummary[]>
  /** The meeting with the state it is in at `at` (`stateOn`). */
  find(key: string, at: Temporal.Instant): Promise<Meeting | null>
  /**
   * Turns the others' votes on or off (`12a`, `14f`). On again only before the first vote, so a
   * vote sent while they were hidden is never shown (`product.md` § Votes).
   */
  setVotesVisible(key: string, isVisible: boolean): Promise<'locked' | 'saved'>
  /**
   * Saves an invitee's vote whole, in place of the one before: while the meeting is in Voting,
   * and only for its own dates. A guest's `name` is kept with their address for every meeting
   * (`13b`); a domain account's comes from the directory and is never changed here.
   */
  vote(ballot: {
    at: Temporal.Instant
    choices: ReadonlyMap<number, VoteValue>
    inviteeId: number
    key: string
    name?: string
  }): Promise<VoteResult>
}

/** The random part of a meeting's address, `/m/{key}`. */
function newKey(): string {
  return randomBytes(12).toString('base64url')
}

/** A guest's personal link token: 32 random bytes. */
export function newToken(): string {
  return randomBytes(32).toString('base64url')
}

/** What the database keeps of a token: its SHA-256, so the database alone opens nothing. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** The wall-clock start as stored, `2026-12-01T18:00`. */
function wallClock(start: Temporal.PlainDateTime): string {
  return start.toString({ smallestUnit: 'minute' })
}

/**
 * Writes an invitee's vote whole, in place of the one before, and when it was sent, inside the
 * caller's transaction. The caller has checked the invitee and the dates.
 */
export async function writeVote(
  database: Database,
  inviteeId: number,
  choices: ReadonlyMap<number, VoteValue>,
  at: Temporal.Instant,
): Promise<void> {
  await database.exec(sql`DELETE FROM votes WHERE invitee_id = ${inviteeId}`)
  for (let [slotId, value] of choices) {
    await database.exec(
      sql`INSERT INTO votes (invitee_id, slot_id, value) VALUES (${inviteeId}, ${slotId}, ${value})`,
    )
  }
  await database.exec(sql`UPDATE invitees SET voted_at = ${stamp(at)} WHERE id = ${inviteeId}`)
}

async function count(
  database: Database,
  organiser: string,
  since: Temporal.Instant,
): Promise<number> {
  let result = await database.exec(
    sql`SELECT COUNT(*) AS n FROM meetings
      WHERE organiser_email = ${organiser} AND created_at >= ${stamp(since)}`,
  )
  return Number(result.rows?.[0]?.['n'] ?? 0)
}

/**
 * One person's meetings in `states` on the Prague day `today`, with what a row of the overview
 * says of each, ordered by `order`. The organiser's name falls back as `organiserNameOf` on the
 * meeting's page does.
 */
function summaries(
  email: string,
  states: readonly MeetingState[],
  today: Temporal.PlainDate,
  order: ReturnType<typeof sql>,
  page?: { limit: number; offset: number },
): ReturnType<typeof sql> {
  let limit = page === undefined ? sql`` : sql`LIMIT ${page.limit} OFFSET ${page.offset}`
  return sql`SELECT meetings.key, meetings.title, ${effectiveState(today)} AS state, meetings.deadline,
      meetings.are_votes_visible, meetings.organiser_email, meetings.created_at, me.voted_at,
      COALESCE(users.display_name, people.name, meetings.organiser_email) AS organiser_name,
      (SELECT COUNT(*) FROM slots WHERE slots.meeting_key = meetings.key) AS slot_count,
      (SELECT MAX(starts_at) FROM slots WHERE slots.meeting_key = meetings.key) AS last_slot,
      (SELECT COUNT(*) FROM invitees WHERE invitees.meeting_key = meetings.key) AS invited,
      (SELECT COUNT(*) FROM invitees
        WHERE invitees.meeting_key = meetings.key AND invitees.voted_at IS NOT NULL) AS voted,
      CASE WHEN me.voted_at IS NULL THEN 0 ELSE (
        SELECT COUNT(*) FROM slots
        WHERE slots.meeting_key = meetings.key
          AND NOT EXISTS (
            SELECT 1 FROM votes WHERE votes.invitee_id = me.id AND votes.slot_id = slots.id)
      ) END AS without_vote
    FROM invitees AS me
    JOIN meetings ON meetings.key = me.meeting_key
    LEFT JOIN users ON users.email = meetings.organiser_email
    LEFT JOIN people ON people.email = meetings.organiser_email
    WHERE me.email = ${email} AND ${effectiveState(today)} IN ${[...states]}
    ORDER BY ${order}
    ${limit}`
}

function toSummary(row: Record<string, unknown>): MeetingSummary {
  return {
    areVotesVisible: row['are_votes_visible'] === 1,
    createdAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    deadline: Temporal.PlainDate.from(String(row['deadline'])),
    invited: Number(row['invited']),
    key: String(row['key']),
    lastSlot:
      typeof row['last_slot'] === 'string' ? Temporal.PlainDateTime.from(row['last_slot']) : null,
    organiser: String(row['organiser_email']),
    organiserName: String(row['organiser_name']),
    slots: Number(row['slot_count']),
    slotsWithoutVote: Number(row['without_vote']),
    state: String(row['state']) as MeetingState,
    title: String(row['title']),
    voted: Number(row['voted']),
    votedAt: parseStamp(row['voted_at']),
  }
}

export function createMeetingStore(database: Database): MeetingStore {
  return {
    async current(email, at) {
      let today = pragueDate(at)
      let found = await database.exec(
        summaries(
          email,
          CURRENT_STATES,
          today,
          sql`${effectiveState(today)} = 'pick', meetings.deadline, meetings.created_at, meetings.key`,
        ),
      )
      return (found.rows ?? []).map(toSummary)
    },

    /* Newest by the latest proposed date, which stands in for the confirmed date and the time
       of the cancellation until they are stored (#1355, #1356). */
    async archive(email, { page }, at) {
      let today = pragueDate(at)
      let [found, counted] = await Promise.all([
        database.exec(
          summaries(
            email,
            ARCHIVED_STATES,
            today,
            sql`last_slot DESC, meetings.created_at DESC, meetings.key`,
            { limit: ARCHIVE_PAGE_SIZE, offset: (page - 1) * ARCHIVE_PAGE_SIZE },
          ),
        ),
        database.exec(
          sql`SELECT COUNT(*) AS n FROM invitees
            JOIN meetings ON meetings.key = invitees.meeting_key
            WHERE invitees.email = ${email}
              AND ${effectiveState(today)} IN ${[...ARCHIVED_STATES]}`,
        ),
      ])
      return {
        rows: (found.rows ?? []).map(toSummary),
        total: Number(counted.rows?.[0]?.['n'] ?? 0),
      }
    },

    create(meeting) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<CreateResult> => {
          let earlier = await db.exec(
            sql`SELECT key FROM meetings
              WHERE submission_key = ${meeting.submissionKey}
                AND organiser_email = ${meeting.organiser}`,
          )
          let earlierKey = earlier.rows?.[0]?.['key']
          if (typeof earlierKey === 'string') return { key: earlierKey, status: 'existing' }

          let dayStart = startOfPragueDay(meeting.at)
          if ((await count(db, meeting.organiser, dayStart)) >= MEETINGS_PER_DAY) {
            return { status: 'meeting-cap' }
          }
          let invitations = meeting.invitees.filter(
            (invitee) => invitee.email !== meeting.organiser,
          )
          let sent = await noticesSince(db, meeting.organiser, dayStart)
          if (sent + invitations.length > NOTICES_PER_DAY) {
            return { remaining: Math.max(0, NOTICES_PER_DAY - sent), status: 'notice-cap' }
          }

          let key = newKey()
          let at = stamp(meeting.at)
          await db.exec(
            sql`INSERT INTO meetings (key, organiser_email, title, description, place,
                duration_minutes, has_meet, are_votes_visible, deadline, state, created_at,
                submission_key)
              VALUES (${key}, ${meeting.organiser}, ${meeting.title}, ${meeting.description},
                ${meeting.place}, ${meeting.durationMinutes}, ${meeting.hasMeet ? 1 : 0},
                ${meeting.areVotesVisible ? 1 : 0}, ${meeting.deadline.toString()}, 'voting',
                ${at}, ${meeting.submissionKey})`,
          )
          if (meeting.hasOpenLink) await insertLink(db, key, meeting.at)
          for (let start of meeting.slots) {
            await db.exec(
              sql`INSERT INTO slots (meeting_key, starts_at) VALUES (${key}, ${wallClock(start)})`,
            )
          }

          let pending: PendingInvitation[] = []
          for (let invitee of meeting.invitees) {
            /* A domain name replaces the one kept; a guest's name is theirs to give, never set
               here, and an address seen before keeps it. */
            await db.exec(
              sql`INSERT INTO people (email, name, kind)
                VALUES (${invitee.email}, ${invitee.kind === 'domain' ? invitee.name : null},
                  ${invitee.kind})
                ON CONFLICT (email) DO UPDATE SET
                  kind = excluded.kind,
                  name = CASE WHEN excluded.kind = 'domain'
                    THEN COALESCE(excluded.name, people.name) ELSE people.name END`,
            )
            let inserted = await db.exec(
              sql`INSERT INTO invitees (meeting_key, email, via_group)
                VALUES (${key}, ${invitee.email}, ${invitee.viaGroup})
                RETURNING id`,
            )
            let inviteeId = Number(inserted.rows?.[0]?.['id'])
            if (invitee.email === meeting.organiser) continue

            let token: string | null = null
            if (invitee.kind === 'guest') {
              token = newToken()
              await db.exec(
                sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
                  VALUES (${inviteeId}, ${hashToken(token)}, ${at})`,
              )
            }
            let notice = await db.exec(
              sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status,
                  created_at)
                VALUES (${key}, ${inviteeId}, ${meeting.organiser}, 'invitation', 'pending',
                  ${at})
                RETURNING id`,
            )
            pending.push({
              email: invitee.email,
              inviteeId,
              isGuest: invitee.kind === 'guest',
              noticeId: Number(notice.rows?.[0]?.['id']),
              token,
            })
          }

          return { invitations: pending, key, status: 'created' }
        }),
      )
    },

    setVotesVisible(key, isVisible) {
      return oneAtATime(database, async () => {
        if (isVisible) {
          let voted = await database.exec(
            sql`SELECT 1 FROM invitees WHERE meeting_key = ${key} AND voted_at IS NOT NULL LIMIT 1`,
          )
          if ((voted.rows ?? []).length > 0) {
            let current = await database.exec(
              sql`SELECT are_votes_visible FROM meetings WHERE key = ${key}`,
            )
            if (current.rows?.[0]?.['are_votes_visible'] !== 1) return 'locked'
          }
        }
        await database.exec(
          sql`UPDATE meetings SET are_votes_visible = ${isVisible ? 1 : 0} WHERE key = ${key}`,
        )
        return 'saved'
      })
    },

    vote({ at, choices, inviteeId, key, name }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<VoteResult> => {
          if ((await stateIn(db, key, at)) !== 'voting') return 'not-voting'

          let invitee = await db.exec(
            sql`SELECT 1 FROM invitees WHERE id = ${inviteeId} AND meeting_key = ${key}`,
          )
          if ((invitee.rows ?? []).length === 0) return 'unknown-invitee'

          let slots = await db.exec(sql`SELECT id FROM slots WHERE meeting_key = ${key}`)
          let own = new Set((slots.rows ?? []).map((slot) => Number(slot['id'])))
          for (let slotId of choices.keys()) {
            if (!own.has(slotId)) return 'unknown-slot'
          }

          await writeVote(db, inviteeId, choices, at)
          if (name !== undefined) {
            await db.exec(
              sql`UPDATE people SET name = ${name}
                WHERE kind = 'guest'
                  AND email = (SELECT email FROM invitees WHERE id = ${inviteeId})`,
            )
          }
          return 'saved'
        }),
      )
    },

    async find(key, at) {
      let found = await database.exec(
        sql`SELECT *, ${effectiveState(pragueDate(at))} AS effective_state
          FROM meetings WHERE key = ${key}`,
      )
      let row = found.rows?.[0]
      if (row === undefined) return null

      let [slots, invitees, votes, openLink] = await Promise.all([
        database.exec(
          sql`SELECT id, starts_at FROM slots WHERE meeting_key = ${key} ORDER BY starts_at, id`,
        ),
        database.exec(
          sql`SELECT invitees.id, invitees.email, invitees.via_group, invitees.voted_at,
              invitees.arrived_via, people.name, people.kind
            FROM invitees JOIN people ON people.email = invitees.email
            WHERE invitees.meeting_key = ${key} ORDER BY invitees.id`,
        ),
        database.exec(
          sql`SELECT votes.invitee_id, votes.slot_id, votes.value
            FROM votes JOIN invitees ON invitees.id = votes.invitee_id
            WHERE invitees.meeting_key = ${key}`,
        ),
        holdingLink(database, key),
      ])

      return {
        areVotesVisible: row['are_votes_visible'] === 1,
        createdAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
        deadline: Temporal.PlainDate.from(String(row['deadline'])),
        description: String(row['description']),
        durationMinutes: Number(row['duration_minutes']),
        hasMeet: row['has_meet'] === 1,
        invitees: (invitees.rows ?? []).map((invitee) => ({
          arrivedVia: invitee['arrived_via'] === 'open-link' ? 'open-link' : 'invitation',
          email: String(invitee['email']),
          id: Number(invitee['id']),
          kind: invitee['kind'] === 'guest' ? 'guest' : 'domain',
          name: typeof invitee['name'] === 'string' ? invitee['name'] : null,
          viaGroup: typeof invitee['via_group'] === 'string' ? invitee['via_group'] : null,
          votedAt: parseStamp(invitee['voted_at']),
        })),
        key,
        openLink,
        organiser: String(row['organiser_email']),
        place: String(row['place']),
        slots: (slots.rows ?? []).map((slot) => ({
          id: Number(slot['id']),
          startsAt: Temporal.PlainDateTime.from(String(slot['starts_at'])),
        })),
        state: String(row['effective_state']) as MeetingState,
        title: String(row['title']),
        votes: (votes.rows ?? []).map((vote) => ({
          inviteeId: Number(vote['invitee_id']),
          slotId: Number(vote['slot_id']),
          value: String(vote['value']) as VoteValue,
        })),
      }
    },
  }
}
