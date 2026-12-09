import { createHash, randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { parseStamp, stamp, startOfPragueDay } from '../domain/time.ts'
import { noticesSince } from './notices.server.ts'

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

export type MeetingState = 'cancelled' | 'confirmed' | 'past' | 'pick' | 'voting'

export type PersonKind = 'domain' | 'guest'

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

export type MeetingInvitee = {
  email: string
  id: number
  kind: PersonKind
  name: string | null
  viaGroup: string | null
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
  organiser: string
  place: string
  slots: { id: number; startsAt: Temporal.PlainDateTime }[]
  state: MeetingState
  title: string
}

export type MeetingStore = {
  create(meeting: NewMeeting): Promise<CreateResult>
  find(key: string): Promise<Meeting | null>
}

/** The random part of a meeting's address, `/m/{key}`. */
function newKey(): string {
  return randomBytes(12).toString('base64url')
}

/** A guest's personal link token: 32 random bytes. */
function newToken(): string {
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

export function createMeetingStore(database: Database): MeetingStore {
  return {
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

    async find(key) {
      let found = await database.exec(sql`SELECT * FROM meetings WHERE key = ${key}`)
      let row = found.rows?.[0]
      if (row === undefined) return null

      let [slots, invitees] = await Promise.all([
        database.exec(
          sql`SELECT id, starts_at FROM slots WHERE meeting_key = ${key} ORDER BY starts_at, id`,
        ),
        database.exec(
          sql`SELECT invitees.id, invitees.email, invitees.via_group, people.name, people.kind
            FROM invitees JOIN people ON people.email = invitees.email
            WHERE invitees.meeting_key = ${key} ORDER BY invitees.id`,
        ),
      ])

      return {
        areVotesVisible: row['are_votes_visible'] === 1,
        createdAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
        deadline: Temporal.PlainDate.from(String(row['deadline'])),
        description: String(row['description']),
        durationMinutes: Number(row['duration_minutes']),
        hasMeet: row['has_meet'] === 1,
        invitees: (invitees.rows ?? []).map((invitee) => ({
          email: String(invitee['email']),
          id: Number(invitee['id']),
          kind: invitee['kind'] === 'guest' ? 'guest' : 'domain',
          name: typeof invitee['name'] === 'string' ? invitee['name'] : null,
          viaGroup: typeof invitee['via_group'] === 'string' ? invitee['via_group'] : null,
        })),
        key,
        organiser: String(row['organiser_email']),
        place: String(row['place']),
        slots: (slots.rows ?? []).map((slot) => ({
          id: Number(slot['id']),
          startsAt: Temporal.PlainDateTime.from(String(slot['starts_at'])),
        })),
        state: String(row['state']) as MeetingState,
        title: String(row['title']),
      }
    },
  }
}
