import { createHash, randomBytes, randomInt } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import {
  type EditableMeeting,
  type EditFormErrors,
  type EditFormValues,
  planEdit,
  type LockChange,
} from '../domain/meeting-edit.ts'
import { canCancel, type MeetingState } from '../domain/meeting-state.ts'
import { MAX_INVITEES } from '../domain/public/invitees.ts'
import { parseStamp, pragueDate, stamp, startOfPragueDay } from '../domain/time.ts'
import {
  type AttemptSent,
  CONFIRMED_EVENT_JOIN,
  type ConfirmedEvent,
  type DeletedEvent,
  dropAttempt,
  eventsOf,
  hasLiveEvent,
} from './calendar-events.server.ts'
import { effectiveState, move, stateIn } from './meeting-moves.server.ts'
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

/** One e-mail to send after the transaction that wrote its notice. */
export type PendingEmail = {
  email: string
  inviteeId: number
  isGuest: boolean
  noticeId: number
  /**
   * A guest's new personal link token, which exists only here and in their e-mail; the links they
   * have keep holding.
   */
  token: string | null
}

export type CreateResult =
  | { invitations: PendingEmail[]; key: string; status: 'created' }
  /** The same form sent again: the meeting the first send saved. */
  | { key: string; status: 'existing' }
  | { status: 'meeting-cap' }
  /** Saving would send more e-mails today than the cap allows; `remaining` still may go. */
  | { remaining: number; status: 'notice-cap' }

/** One changed-dates e-mail (`14h`): what became of the vote its reader had sent. */
export type PendingChange = PendingEmail & {
  /** Whether they still have a choice at one of the dates that stayed. */
  keepsVote: boolean
  /** Every date the save removed, with how they had voted there; `null` for no choice. */
  removed: { startsAt: Temporal.PlainDateTime; vote: VoteValue | null }[]
}

export type EditResult =
  /** `changes` is empty when the dates stayed or nobody but the organiser had voted. */
  | { added: Temporal.PlainDateTime[]; changes: PendingChange[]; status: 'saved' }
  | { errors: EditFormErrors; status: 'refused' }
  | { change: LockChange; errors: EditFormErrors; status: 'locks-changed' }
  /** An attempt to confirm stands that the caller has not settled. */
  | { status: 'confirming' | 'not-voting' }
  /** Telling all `recipients` would send more e-mails today than the cap's `remaining`. */
  | { recipients: number; remaining: number; status: 'notice-cap' }

export type InviteResult =
  /** `skipped` were invited already: they stay as they are and get nothing. */
  | { invitations: PendingEmail[]; skipped: number; status: 'invited' }
  | { status: 'confirming' | 'not-voting' }
  | { recipients: number; remaining: number; status: 'notice-cap' }
  /** The new ones do not fit: only `room` more people may be invited. */
  | { room: number; status: 'too-many' }

export type RemindResult =
  | { reminders: PendingEmail[]; status: 'written' }
  /** Everybody but the organiser has voted. */
  | { status: 'nobody' }
  | { status: 'not-voting' }
  /** Reminded at `lastAt`, within `REMINDER_INTERVAL`. */
  | { lastAt: Temporal.Instant; status: 'too-soon' }
  /** Reminding all `recipients` would send more e-mails today than the cap's `remaining`. */
  | { recipients: number; remaining: number; status: 'notice-cap' }

export type CancelResult =
  /** `cancellations` is empty when the meeting invites nobody but its organiser. */
  | { cancellations: PendingEmail[]; status: 'cancelled' }
  /** An attempt to confirm stands that the caller has not settled. */
  | { status: 'confirming' }
  /** The meeting neither votes nor waits for its date. */
  | { status: 'not-open' }

/** What the organiser's _Bez hlasu_ needs to tell whether _Připomenout_ can go (`14j`). */
export type ReminderState = {
  /** The last reminder that was not lost whole; `null` before the first. */
  lastAt: Temporal.Instant | null
  /** E-mails the organiser may still send today. */
  remaining: number
}

/** A meeting is reminded at most once in this long (`14a`), however the reminder was sent. */
export const REMINDER_INTERVAL = Temporal.Duration.from({ hours: 24 })

/**
 * When `key` was last reminded (`14j`). A reminder of which no e-mail was confirmed does not count,
 * so the window does not start, even if somebody may then be reminded twice.
 */
async function lastReminderAt(db: Database, key: string): Promise<Temporal.Instant | null> {
  let found = await db.exec(
    sql`SELECT MAX(created_at) AS at FROM notices
      WHERE meeting_key = ${key} AND kind = 'reminder' AND status <> 'failed'`,
  )
  return parseStamp(found.rows?.[0]?.['at'])
}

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
  /** When the meeting was cancelled; `null` for any other state. */
  cancelledAt: Temporal.Instant | null
  createdAt: Temporal.Instant
  deadline: Temporal.PlainDate
  /** The event in the calendar since a date was confirmed (`14e`); `null` before. */
  confirmedEvent: ConfirmedEvent | null
  /** The event deleted in the calendar, until a date is confirmed again or voting extended. */
  deletedEvent: DeletedEvent | null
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
  /** When the meeting was cancelled; `null` for any other state. */
  cancelledAt: Temporal.Instant | null
  /**
   * The confirmed date as the calendar holds it, `null` before a date is confirmed (`11a`); of a
   * cancelled meeting the date it had (`11d`).
   */
  confirmed: { endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime } | null
  createdAt: Temporal.Instant
  deadline: Temporal.PlainDate
  /** The confirmed event was deleted in the calendar and no date is confirmed since (`11f`). */
  hasDeletedEvent: boolean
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
  /**
   * Cancels a meeting that votes or waits for its date, for good (`14q`): the dates, the votes and
   * a deleted event's date stay. Everybody invited but the organiser gets one cancellation e-mail,
   * a guest with a new personal link beside those they have. The daily cap does not hold it back,
   * since people would otherwise come to a meeting that does not take place; its e-mails count in
   * the cap like any other.
   *
   * @param change.dropping The attempt to confirm that `settle` found to have come to nothing.
   */
  cancel(change: {
    at: Temporal.Instant
    dropping: AttemptSent | null
    key: string
  }): Promise<CancelResult>
  create(meeting: NewMeeting): Promise<CreateResult>
  /**
   * Saves the edit form (`14f`) while voting, whole or not at all, checked against the rows its
   * transaction reads (`planEdit`). A removed date takes its votes; when the dates change, every
   * voter but the organiser gets one changed-dates e-mail, counted in the organiser's daily cap.
   *
   * @param change.dropping The attempt to confirm that `settle` found to have come to nothing.
   */
  edit(change: {
    at: Temporal.Instant
    dropping: AttemptSent | null
    form: EditFormValues
    key: string
  }): Promise<EditResult>
  /**
   * Opens voting again until `deadline` (`14b`), only from PickDate; the votes stay and no
   * e-mail goes. The caller has checked the new deadline (`checkExtension`).
   */
  extend(extension: {
    at: Temporal.Instant
    deadline: Temporal.PlainDate
    key: string
  }): Promise<'extended' | 'not-pick'>
  /**
   * The meetings in Voting, PickDate or Confirmed that invite `email`, the organiser's own
   * included: those still voting before those whose voting ended (`11a`), each by the soonest
   * deadline, then the oldest. The state is the one it is in at `at` (`stateOn`).
   */
  current(email: string, at: Temporal.Instant): Promise<MeetingSummary[]>
  /** The meeting with the state it is in at `at` (`stateOn`). */
  find(key: string, at: Temporal.Instant): Promise<Meeting | null>
  /**
   * Invites more people while voting (_Pozvat další_, `14a`), all of those new to the meeting or
   * none. Whoever is invited already is left as they are, also when they came through the open
   * link.
   *
   * @param change.dropping The attempt to confirm that `settle` found to have come to nothing.
   */
  invite(change: {
    at: Temporal.Instant
    dropping: AttemptSent | null
    invitees: readonly NewInvitee[]
    key: string
  }): Promise<InviteResult>
  /**
   * Writes a reminder for every invitee without a vote but the organiser (`14a`), while voting
   * and at most once in `REMINDER_INTERVAL`, counted in the organiser's daily cap. A guest gets a
   * new personal link beside the one from the invitation, which keeps holding.
   */
  remind(reminder: { at: Temporal.Instant; key: string }): Promise<RemindResult>
  /** When the meeting was last reminded and how much of the organiser's day is left (`14j`). */
  reminderState(query: { at: Temporal.Instant; key: string }): Promise<ReminderState>
  /**
   * Removes somebody who came through the open link (`17h`), while voting: their votes, links and
   * notices go with them, and their unconfirmed votes through the meeting's links are marked
   * replaced, so an e-mail still in their inbox cannot add them back.
   */
  removeJoined(removal: {
    at: Temporal.Instant
    inviteeId: number
    key: string
  }): Promise<'not-joined' | 'not-voting' | 'removed'>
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

/**
 * The id of a new proposed date, random so that none is ever used again: an open page, a vote
 * waiting for its confirmation or an old _Vybrat_ dialog names a removed date by it, and would
 * otherwise act on the date that took its number. At most 15 digits, which `parseChoices` and
 * `readEditForm` read.
 */
function newSlotId(): number {
  return randomInt(1, 2 ** 48)
}

async function insertSlots(
  db: Database,
  key: string,
  starts: readonly Temporal.PlainDateTime[],
): Promise<void> {
  for (let start of starts) {
    await db.exec(
      sql`INSERT INTO slots (id, meeting_key, starts_at)
        VALUES (${newSlotId()}, ${key}, ${wallClock(start)})`,
    )
  }
}

/**
 * Writes the notice of one e-mail, with a new personal link for a guest, inside the caller's
 * transaction, which has counted it in the daily cap where the cap holds it back.
 */
async function writeNotice(
  db: Database,
  notice: {
    at: Temporal.Instant
    email: string
    inviteeId: number
    isGuest: boolean
    key: string
    kind: 'cancellation' | 'dates-changed' | 'invitation' | 'reminder'
    organiser: string
  },
): Promise<PendingEmail> {
  let { email, inviteeId, isGuest } = notice
  let at = stamp(notice.at)
  let token: string | null = null
  if (isGuest) {
    token = newToken()
    await db.exec(
      sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
        VALUES (${inviteeId}, ${hashToken(token)}, ${at})`,
    )
  }
  let inserted = await db.exec(
    sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status, created_at)
      VALUES (${notice.key}, ${inviteeId}, ${notice.organiser}, ${notice.kind}, 'pending', ${at})
      RETURNING id`,
  )
  return { email, inviteeId, isGuest, noticeId: Number(inserted.rows?.[0]?.['id']), token }
}

/**
 * Adds people to a meeting inside the caller's transaction, which has checked that none is in it
 * and counted their invitations, and writes an invitation for each but the organiser.
 */
async function addInvitees(
  db: Database,
  addition: {
    at: Temporal.Instant
    invitees: readonly NewInvitee[]
    key: string
    organiser: string
  },
): Promise<PendingEmail[]> {
  let { at, invitees, key, organiser } = addition
  let invitations: PendingEmail[] = []
  for (let invitee of invitees) {
    /* A domain name replaces the one kept; a guest's name is theirs to give, never set here, and
       an address seen before keeps it. */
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
    if (invitee.email === organiser) continue
    invitations.push(
      await writeNotice(db, {
        at,
        email: invitee.email,
        inviteeId: Number(inserted.rows?.[0]?.['id']),
        isGuest: invitee.kind === 'guest',
        key,
        kind: 'invitation',
        organiser,
      }),
    )
  }
  return invitations
}

async function organiserOf(db: Database, key: string): Promise<string> {
  let found = await db.exec(sql`SELECT organiser_email FROM meetings WHERE key = ${key}`)
  return String(found.rows?.[0]?.['organiser_email'])
}

/** The meeting as `planEdit` checks a form against it, read inside the caller's transaction. */
async function readEditable(db: Database, key: string): Promise<EditableMeeting> {
  let found = await db.exec(
    sql`SELECT *, EXISTS (SELECT 1 FROM invitees
        WHERE invitees.meeting_key = meetings.key AND invitees.voted_at IS NOT NULL) AS has_votes
      FROM meetings WHERE key = ${key}`,
  )
  let row = found.rows?.[0] ?? {}
  let slots = await db.exec(
    sql`SELECT id, starts_at FROM slots WHERE meeting_key = ${key} ORDER BY starts_at, id`,
  )
  return {
    areVotesVisible: row['are_votes_visible'] === 1,
    deadline: Temporal.PlainDate.from(String(row['deadline'])),
    description: String(row['description']),
    durationMinutes: Number(row['duration_minutes']),
    hasVotes: row['has_votes'] === 1,
    place: String(row['place']),
    slots: (slots.rows ?? []).map((slot) => ({
      id: Number(slot['id']),
      startsAt: Temporal.PlainDateTime.from(String(slot['starts_at'])),
    })),
    title: String(row['title']),
  }
}

/**
 * Everybody who has voted but the organiser, with what they lose when the dates `removed` go,
 * read inside the caller's transaction before anything is deleted.
 */
async function votersLosing(
  db: Database,
  key: string,
  organiser: string,
  removed: EditableMeeting['slots'],
): Promise<
  (Pick<PendingChange, 'keepsVote' | 'removed'> & Omit<PendingEmail, 'noticeId' | 'token'>)[]
> {
  let voters = await db.exec(
    sql`SELECT invitees.id, invitees.email, people.kind
      FROM invitees JOIN people ON people.email = invitees.email
      WHERE invitees.meeting_key = ${key} AND invitees.voted_at IS NOT NULL
        AND invitees.email <> ${organiser}
      ORDER BY invitees.id`,
  )
  let choices = await db.exec(
    sql`SELECT votes.invitee_id, votes.slot_id, votes.value
      FROM votes JOIN invitees ON invitees.id = votes.invitee_id
      WHERE invitees.meeting_key = ${key}`,
  )
  return (voters.rows ?? []).map((voter) => {
    let inviteeId = Number(voter['id'])
    let own = new Map(
      (choices.rows ?? [])
        .filter((choice) => Number(choice['invitee_id']) === inviteeId)
        .map((choice) => [Number(choice['slot_id']), String(choice['value']) as VoteValue]),
    )
    return {
      email: String(voter['email']),
      inviteeId,
      isGuest: voter['kind'] === 'guest',
      keepsVote: [...own.keys()].some((slotId) => !removed.some((slot) => slot.id === slotId)),
      removed: removed.map((slot) => ({
        startsAt: slot.startsAt,
        vote: own.get(slot.id) ?? null,
      })),
    }
  })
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
      meetings.are_votes_visible, meetings.organiser_email, meetings.created_at,
      meetings.cancelled_at, me.voted_at,
      COALESCE(users.display_name, people.name, meetings.organiser_email) AS organiser_name,
      confirmed.starts_at AS confirmed_starts_at, confirmed.ends_at AS confirmed_ends_at,
      EXISTS (SELECT 1 FROM calendar_events AS deleted
        WHERE deleted.meeting_key = meetings.key AND deleted.deleted_at IS NOT NULL) AS has_deleted,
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
    ${CONFIRMED_EVENT_JOIN}
    WHERE me.email = ${email} AND ${effectiveState(today)} IN ${[...states]}
    ORDER BY ${order}
    ${limit}`
}

function toSummary(row: Record<string, unknown>): MeetingSummary {
  let startsAt = row['confirmed_starts_at']
  let endsAt = row['confirmed_ends_at']
  return {
    areVotesVisible: row['are_votes_visible'] === 1,
    cancelledAt: parseStamp(row['cancelled_at']),
    confirmed:
      typeof startsAt === 'string' && typeof endsAt === 'string'
        ? {
            endsAt: Temporal.PlainDateTime.from(endsAt),
            startsAt: Temporal.PlainDateTime.from(startsAt),
          }
        : null,
    createdAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    deadline: Temporal.PlainDate.from(String(row['deadline'])),
    hasDeletedEvent: row['has_deleted'] === 1,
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

    /* Newest by the day the meeting was cancelled or took place. `cancelled_at` is UTC and the
       dates are the Prague clock, so a cancelled meeting and one that took place within two hours
       of it may swap: the rows show the day alone, and nothing else rests on their order. */
    async archive(email, { page }, at) {
      let today = pragueDate(at)
      let [found, counted] = await Promise.all([
        database.exec(
          summaries(
            email,
            ARCHIVED_STATES,
            today,
            sql`COALESCE(meetings.cancelled_at, confirmed.starts_at, last_slot) DESC,
              meetings.created_at DESC, meetings.key`,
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

    cancel({ at, dropping, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<CancelResult> => {
          /* Asked before the move, which would take a confirmed meeting too and leave its event in
             the calendar. */
          let state = await stateIn(db, key, at)
          if (state === null || !canCancel(state)) return { status: 'not-open' }
          if (await hasLiveEvent(db, key, dropping)) return { status: 'confirming' }

          if (dropping !== null) await dropAttempt(db, key, dropping)
          await move(db, key, 'cancelled', at, sql`, cancelled_at = ${stamp(at)}`)
          let organiser = await organiserOf(db, key)
          let found = await db.exec(
            sql`SELECT invitees.id, invitees.email, people.kind
              FROM invitees JOIN people ON people.email = invitees.email
              WHERE invitees.meeting_key = ${key} AND invitees.email <> ${organiser}
              ORDER BY invitees.id`,
          )
          let cancellations: PendingEmail[] = []
          for (let row of found.rows ?? []) {
            cancellations.push(
              await writeNotice(db, {
                at,
                email: String(row['email']),
                inviteeId: Number(row['id']),
                isGuest: row['kind'] === 'guest',
                key,
                kind: 'cancellation',
                organiser,
              }),
            )
          }
          return { cancellations, status: 'cancelled' }
        }),
      )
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
          await insertSlots(db, key, meeting.slots)
          let { invitees, organiser } = meeting
          let pending = await addInvitees(db, { at: meeting.at, invitees, key, organiser })
          return { invitations: pending, key, status: 'created' }
        }),
      )
    },

    edit({ at, dropping, form, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<EditResult> => {
          if ((await stateIn(db, key, at)) !== 'voting') return { status: 'not-voting' }
          if (await hasLiveEvent(db, key, dropping)) return { status: 'confirming' }
          let current = await readEditable(db, key)
          let check = planEdit(current, form, at)
          if (check.status !== 'planned') return check

          let { plan } = check
          let organiser = await organiserOf(db, key)
          let removed = current.slots.filter((slot) => plan.removed.includes(slot.id))
          let isChangingDates = plan.added.length > 0 || removed.length > 0
          let voters = isChangingDates ? await votersLosing(db, key, organiser, removed) : []
          let sent = await noticesSince(db, organiser, startOfPragueDay(at))
          if (voters.length > 0 && sent + voters.length > NOTICES_PER_DAY) {
            return {
              recipients: voters.length,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          if (dropping !== null) await dropAttempt(db, key, dropping)
          await db.exec(
            sql`UPDATE meetings SET title = ${plan.title}, description = ${plan.description},
                place = ${plan.place}, duration_minutes = ${plan.durationMinutes},
                deadline = ${plan.deadline.toString()},
                are_votes_visible = ${plan.areVotesVisible ? 1 : 0}
              WHERE key = ${key}`,
          )
          for (let slotId of plan.removed) {
            await db.exec(sql`DELETE FROM slots WHERE id = ${slotId} AND meeting_key = ${key}`)
          }
          await insertSlots(db, key, plan.added)

          let changes: PendingChange[] = []
          for (let voter of voters) {
            let { email, inviteeId, isGuest, keepsVote } = voter
            let notice = { at, email, inviteeId, isGuest, key, organiser }
            let pending = await writeNotice(db, { ...notice, kind: 'dates-changed' })
            changes.push({ ...pending, keepsVote, removed: voter.removed })
          }
          return { added: plan.added, changes, status: 'saved' }
        }),
      )
    },

    invite({ at, dropping, invitees, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<InviteResult> => {
          if ((await stateIn(db, key, at)) !== 'voting') return { status: 'not-voting' }
          if (await hasLiveEvent(db, key, dropping)) return { status: 'confirming' }

          let found = await db.exec(sql`SELECT email FROM invitees WHERE meeting_key = ${key}`)
          let invited = new Set((found.rows ?? []).map((row) => String(row['email'])))
          let added = invitees.filter((invitee) => !invited.has(invitee.email))
          if (invited.size + added.length > MAX_INVITEES) {
            return { room: Math.max(0, MAX_INVITEES - invited.size), status: 'too-many' }
          }
          let organiser = await organiserOf(db, key)
          let sent = await noticesSince(db, organiser, startOfPragueDay(at))
          if (added.length > 0 && sent + added.length > NOTICES_PER_DAY) {
            return {
              recipients: added.length,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          if (dropping !== null) await dropAttempt(db, key, dropping)
          return {
            invitations: await addInvitees(db, { at, invitees: added, key, organiser }),
            skipped: invitees.length - added.length,
            status: 'invited',
          }
        }),
      )
    },

    /* An event deleted in the calendar stops being news once voting runs again (`14b`). */
    extend({ at, deadline, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let isMoved = await move(db, key, 'voting', at, sql`, deadline = ${deadline.toString()}`)
          if (!isMoved) return 'not-pick'
          await db.exec(
            sql`DELETE FROM calendar_events
              WHERE meeting_key = ${key} AND deleted_at IS NOT NULL`,
          )
          return 'extended'
        }),
      )
    },

    remind({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<RemindResult> => {
          if ((await stateIn(db, key, at)) !== 'voting') return { status: 'not-voting' }

          let lastAt = await lastReminderAt(db, key)
          if (lastAt !== null && Temporal.Instant.compare(at, lastAt.add(REMINDER_INTERVAL)) < 0) {
            return { lastAt, status: 'too-soon' }
          }

          let organiser = await organiserOf(db, key)
          let found = await db.exec(
            sql`SELECT invitees.id, invitees.email, people.kind
              FROM invitees JOIN people ON people.email = invitees.email
              WHERE invitees.meeting_key = ${key} AND invitees.voted_at IS NULL
                AND invitees.email <> ${organiser}
              ORDER BY invitees.id`,
          )
          let without = found.rows ?? []
          if (without.length === 0) return { status: 'nobody' }
          let sent = await noticesSince(db, organiser, startOfPragueDay(at))
          if (sent + without.length > NOTICES_PER_DAY) {
            return {
              recipients: without.length,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          let reminders: PendingEmail[] = []
          for (let row of without) {
            reminders.push(
              await writeNotice(db, {
                at,
                email: String(row['email']),
                inviteeId: Number(row['id']),
                isGuest: row['kind'] === 'guest',
                key,
                kind: 'reminder',
                organiser,
              }),
            )
          }
          return { reminders, status: 'written' }
        }),
      )
    },

    async reminderState({ at, key }) {
      let lastAt = await lastReminderAt(database, key)
      let found = await database.exec(sql`SELECT organiser_email FROM meetings WHERE key = ${key}`)
      let organiser = found.rows?.[0]?.['organiser_email']
      let sent =
        typeof organiser === 'string'
          ? await noticesSince(database, organiser, startOfPragueDay(at))
          : 0
      return { lastAt, remaining: Math.max(0, NOTICES_PER_DAY - sent) }
    },

    removeJoined({ at, inviteeId, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if ((await stateIn(db, key, at)) !== 'voting') return 'not-voting'
          let found = await db.exec(
            sql`SELECT email FROM invitees
              WHERE id = ${inviteeId} AND meeting_key = ${key} AND arrived_via = 'open-link'`,
          )
          let email = found.rows?.[0]?.['email']
          if (typeof email !== 'string') return 'not-joined'

          await db.exec(sql`DELETE FROM invitees WHERE id = ${inviteeId}`)
          await db.exec(
            sql`UPDATE pending_votes SET replaced_at = ${stamp(at)}
              WHERE email = ${email} AND confirmed_at IS NULL AND replaced_at IS NULL
                AND open_link_id IN (SELECT id FROM open_links WHERE meeting_key = ${key})`,
          )
          return 'removed'
        }),
      )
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

      let [slots, invitees, votes, openLink, events] = await Promise.all([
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
        eventsOf(database, key),
      ])

      return {
        areVotesVisible: row['are_votes_visible'] === 1,
        cancelledAt: parseStamp(row['cancelled_at']),
        confirmedEvent: events.event,
        createdAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
        deadline: Temporal.PlainDate.from(String(row['deadline'])),
        deletedEvent: events.deleted,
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
