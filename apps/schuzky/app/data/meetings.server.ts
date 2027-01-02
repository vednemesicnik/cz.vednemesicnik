import { createHash, randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { and, eq, gte, inList, isNull, ne, notNull, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  type EditableMeeting,
  type EditFormErrors,
  type EditFormValues,
  planEdit,
  type LockChange,
} from '../domain/meeting-edit.ts'
import { ARCHIVED_STATES, MEETING_STATES, type MeetingState } from '../domain/meeting-state.ts'
import { MAX_INVITEES } from '../domain/public/invitees.ts'
import { pragueDate, stamp, startOfPragueDay } from '../domain/time.ts'
import {
  type AttemptSent,
  CONFIRMED_EVENT_JOIN,
  type ConfirmedEvent,
  type DeletedEvent,
  dropAttempt,
  eventsOf,
  hasLiveEvent,
} from './calendar-events.server.ts'
import {
  type CancelChange,
  type CancellationFinish,
  cancelMeeting,
  type CancelResult,
  finishCancellation,
  type FinishResult,
} from './cancel-meeting.server.ts'
import { keepInvitedPerson } from './invited-people.server.ts'
import { inviteesOf } from './invitees.server.ts'
import { effectiveState, isReadAs, move, stateIn, stateOf } from './meeting-moves.server.ts'
import { insertNotice, noticesSince, type ToldArrangement } from './notices.server.ts'
import { holdingLink, insertLink, linkIdsOf, type OpenLink } from './open-links.server.ts'
import {
  calendarEvents,
  guestLinks,
  invitedPeople,
  invitees as inviteesTable,
  meetings,
  type MeetingsRow,
  notices,
  pendingVotes,
  slots as slotsTable,
  votes as votesTable,
} from './schema.generated.ts'
import { insertSlots, slotsOf } from './slots.server.ts'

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
export type Vote = { inviteeId: string; slotId: string; value: VoteValue }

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
  inviteeId: string
  isGuest: boolean
  /** The e-mail's idempotency key, written with its notice and sent with every attempt at it. */
  mailKey: string
  noticeId: string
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
async function lastReminderAt(database: Database, key: string): Promise<Temporal.Instant | null> {
  let last = await database.findOne(notices, {
    orderBy: ['created_at', 'desc'],
    where: and(
      eq(notices.meeting_key, key),
      eq(notices.kind, 'reminder'),
      ne(notices.status, 'failed'),
    ),
  })
  return last === null ? null : Temporal.Instant.from(last.created_at)
}

/** How an invitee came: invited by the organiser, or through the open link (`17h`). */
export type ArrivedVia = 'invitation' | 'open-link'

export type MeetingInvitee = {
  arrivedVia: ArrivedVia
  email: string
  id: string
  kind: PersonKind
  name: string | null
  /** When a guest put the nudge to ask for an account away (`13b`); `null` until then. */
  promptDismissedAt: Temporal.Instant | null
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
  /** The event deleted in the calendar (`DeletedEvent`). */
  deletedEvent: DeletedEvent | null
  description: string
  durationMinutes: number
  hasMeet: boolean
  /** The app cancelled the meeting by itself, with no date confirmed (`domain/abandonment.ts`). */
  isAbandoned: boolean
  /** The organiser first, then in the order they were invited. */
  invitees: MeetingInvitee[]
  key: string
  /** The open link that holds, `null` while it is off. */
  openLink: OpenLink | null
  organiser: string
  place: string
  slots: { id: string; startsAt: Temporal.PlainDateTime }[]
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
  /** The app cancelled the meeting by itself, with no date confirmed (`domain/abandonment.ts`). */
  isAbandoned: boolean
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

export type MeetingStore = {
  /** The meetings in the archive that invite `email`, newest first, `ARCHIVE_PAGE_SIZE` a page. */
  archive(
    email: string,
    options: { page: number },
    at: Temporal.Instant,
  ): Promise<{ rows: MeetingSummary[]; total: number }>
  /** Cancels a meeting before its date is confirmed, for good (`cancel-meeting.server.ts`). */
  cancel(change: CancelChange): Promise<CancelResult>
  /** Cancels a confirmed meeting whose event is gone, for good (`cancel-meeting.server.ts`). */
  finishCancellation(finish: CancellationFinish): Promise<FinishResult>
  create(meeting: NewMeeting): Promise<CreateResult>
  /**
   * Puts the nudge to ask for an account away from one invitee's page of one meeting (`13b`), in
   * whatever state the meeting is. The first time stays.
   */
  dismissAccountPrompt(dismissal: {
    at: Temporal.Instant
    inviteeId: string
    key: string
  }): Promise<void>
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
   * notices go with them, and so do their pending votes through the meeting's links, confirmed or
   * not. Nothing here keeps their address, and an e-mail still in their inbox cannot add them back.
   */
  removeJoined(removal: {
    at: Temporal.Instant
    inviteeId: string
    key: string
  }): Promise<'not-joined' | 'not-voting' | 'removed'>
  /**
   * Saves an invitee's vote whole, in place of the one before: while the meeting is in Voting,
   * and only for its own dates. A guest's `name` is kept with their address for every meeting
   * (`13b`); a domain account's comes from the directory and is never changed here.
   */
  vote(ballot: {
    at: Temporal.Instant
    choices: ReadonlyMap<string, VoteValue>
    inviteeId: string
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

/** Stores a guest's personal link, of which only the hash of `token` is kept. */
export async function insertGuestLink(
  database: Database,
  inviteeId: string,
  token: string,
  at: Temporal.Instant,
): Promise<void> {
  await database.create(guestLinks, {
    created_at: stamp(at),
    id: newRowId(),
    invitee_id: inviteeId,
    token_hash: hashToken(token),
  })
}

/**
 * Writes the notice of one e-mail, with a new personal link for a guest, inside the caller's
 * transaction, which has counted it in the daily cap where the cap holds it back.
 */
export async function writeNotice(
  database: Database,
  notice: {
    at: Temporal.Instant
    email: string
    inviteeId: string
    isGuest: boolean
    key: string
    kind:
      | 'cancellation'
      | 'cancellation-warning'
      | 'date-confirmed'
      | 'date-dropped'
      | 'dates-changed'
      | 'invitation'
      | 'meeting-changed'
      | 'pick-date'
      | 'reminder'
    organiser: string
    told?: ToldArrangement
  },
): Promise<PendingEmail> {
  let { email, inviteeId, isGuest } = notice
  let token = isGuest ? newToken() : null
  if (token !== null) await insertGuestLink(database, inviteeId, token, notice.at)
  let written = await insertNotice(database, {
    at: notice.at,
    inviteeId,
    kind: notice.kind,
    meetingKey: notice.key,
    organiser: notice.organiser,
    told: notice.told,
  })
  return { email, inviteeId, isGuest, ...written, token }
}

export type WriteNotice = typeof writeNotice

/**
 * Adds people to a meeting inside the caller's transaction, which has checked that none is in it
 * and counted their invitations, and writes an invitation for each but the organiser.
 */
async function addInvitees(
  transaction: Database,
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
    let { email, kind, name, viaGroup } = invitee
    await keepInvitedPerson(transaction, { email, kind, name })
    let inviteeId = newRowId()
    await transaction.create(inviteesTable, {
      email,
      id: inviteeId,
      meeting_key: key,
      via_group: viaGroup,
    })
    if (email === organiser) continue
    invitations.push(
      await writeNotice(transaction, {
        at,
        email,
        inviteeId,
        isGuest: kind === 'guest',
        key,
        kind: 'invitation',
        organiser,
      }),
    )
  }
  return invitations
}

/** Meeting `key`, whose state the caller's transaction has read already. */
async function foundMeeting(transaction: Database, key: string): Promise<MeetingsRow> {
  let meeting = await transaction.find(meetings, { key })
  if (meeting === null) throw new Error('The meeting is gone within its own transaction.')
  return meeting
}

/** The meeting as `planEdit` checks a form against it, read inside the caller's transaction. */
async function readEditable(transaction: Database, meeting: MeetingsRow): Promise<EditableMeeting> {
  let voter = await transaction.findOne(inviteesTable, {
    where: and(eq(inviteesTable.meeting_key, meeting.key), notNull(inviteesTable.voted_at)),
  })
  return {
    areVotesVisible: meeting.are_votes_visible,
    deadline: Temporal.PlainDate.from(meeting.deadline),
    description: meeting.description,
    durationMinutes: meeting.duration_minutes,
    hasVotes: voter !== null,
    place: meeting.place,
    slots: await slotsOf(transaction, meeting.key),
    title: meeting.title,
  }
}

/** Every choice of everybody meeting `key` invites. */
async function votesOf(database: Database, key: string): Promise<Vote[]> {
  return database
    .query(votesTable)
    .join(inviteesTable, eq(inviteesTable.id, votesTable.invitee_id))
    .where(eq(inviteesTable.meeting_key, key))
    .select({
      inviteeId: votesTable.invitee_id,
      slotId: votesTable.slot_id,
      value: votesTable.value,
    })
    .all()
}

/**
 * Everybody who has voted but the organiser, with what they lose when the dates `removed` go,
 * read inside the caller's transaction before anything is deleted.
 */
async function votersLosing(
  transaction: Database,
  key: string,
  organiser: string,
  removed: EditableMeeting['slots'],
): Promise<
  (Pick<PendingChange, 'keepsVote' | 'removed'> &
    Omit<PendingEmail, 'mailKey' | 'noticeId' | 'token'>)[]
> {
  let invited = await inviteesOf(transaction, key)
  let choices = await votesOf(transaction, key)
  return invited
    .filter((invitee) => invitee.votedAt !== null && invitee.email !== organiser)
    .map((voter) => {
      let own = new Map(
        choices
          .filter((choice) => choice.inviteeId === voter.id)
          .map((choice) => [choice.slotId, choice.value]),
      )
      return {
        email: voter.email,
        inviteeId: voter.id,
        isGuest: voter.kind === 'guest',
        keepsVote: [...own.keys()].some((slotId) => !removed.some((slot) => slot.id === slotId)),
        removed: removed.map((slot) => ({
          startsAt: slot.startsAt,
          vote: own.get(slot.id) ?? null,
        })),
      }
    })
}

/**
 * Writes an invitee's vote whole, in place of the one before, and when it was sent, inside the
 * caller's transaction. The caller has checked the invitee and the dates.
 */
export async function writeVote(
  transaction: Database,
  inviteeId: string,
  choices: ReadonlyMap<string, VoteValue>,
  at: Temporal.Instant,
): Promise<void> {
  await transaction.deleteMany(votesTable, { where: { invitee_id: inviteeId } })
  for (let [slotId, value] of choices) {
    await transaction.create(votesTable, { invitee_id: inviteeId, slot_id: slotId, value })
  }
  await transaction.update(inviteesTable, inviteeId, { voted_at: stamp(at) })
}

/** The meetings `organiser` has created since `since`. */
function meetingsSince(
  database: Database,
  organiser: string,
  since: Temporal.Instant,
): Promise<number> {
  return database.count(meetings, {
    where: and(eq(meetings.organiser_email, organiser), gte(meetings.created_at, stamp(since))),
  })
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
      meetings.cancelled_at, meetings.is_abandoned, me.voted_at,
      COALESCE(people.display_name, invited_people.name, meetings.organiser_email) AS organiser_name,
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
    LEFT JOIN people ON people.email = meetings.organiser_email
    LEFT JOIN invited_people ON invited_people.email = meetings.organiser_email
    ${CONFIRMED_EVENT_JOIN}
    WHERE me.email = ${email} AND ${effectiveState(today)} IN ${[...states]}
    ORDER BY ${order}
    ${limit}`
}

function toSummary(found: Record<string, unknown>): MeetingSummary {
  let row = readRow('meetings', found)
  let startsAt = row.optionalText('confirmed_starts_at')
  let endsAt = row.optionalText('confirmed_ends_at')
  let lastSlot = row.optionalText('last_slot')
  return {
    areVotesVisible: row.bool('are_votes_visible'),
    cancelledAt: row.optionalStamp('cancelled_at'),
    confirmed:
      startsAt !== null && endsAt !== null
        ? {
            endsAt: Temporal.PlainDateTime.from(endsAt),
            startsAt: Temporal.PlainDateTime.from(startsAt),
          }
        : null,
    createdAt: row.stamp('created_at'),
    deadline: Temporal.PlainDate.from(row.text('deadline')),
    hasDeletedEvent: row.bool('has_deleted'),
    invited: row.integer('invited'),
    isAbandoned: row.bool('is_abandoned'),
    key: row.text('key'),
    lastSlot: lastSlot === null ? null : Temporal.PlainDateTime.from(lastSlot),
    organiser: row.text('organiser_email'),
    organiserName: row.text('organiser_name'),
    slots: row.integer('slot_count'),
    slotsWithoutVote: row.integer('without_vote'),
    state: row.oneOf('state', MEETING_STATES),
    title: row.text('title'),
    voted: row.integer('voted'),
    votedAt: row.optionalStamp('voted_at'),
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
      let [found, total] = await Promise.all([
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
        database
          .query(inviteesTable)
          .join(meetings, eq(meetings.key, inviteesTable.meeting_key))
          .where(and(eq(inviteesTable.email, email), isReadAs(ARCHIVED_STATES, today)))
          .count(),
      ])
      return { rows: (found.rows ?? []).map(toSummary), total }
    },

    cancel(change) {
      return cancelMeeting(database, change, writeNotice)
    },

    finishCancellation(finish) {
      return finishCancellation(database, finish, writeNotice)
    },

    create(meeting) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<CreateResult> => {
          let earlier = await transaction.findOne(meetings, {
            where: { organiser_email: meeting.organiser, submission_key: meeting.submissionKey },
          })
          if (earlier !== null) return { key: earlier.key, status: 'existing' }

          let dayStart = startOfPragueDay(meeting.at)
          if ((await meetingsSince(transaction, meeting.organiser, dayStart)) >= MEETINGS_PER_DAY) {
            return { status: 'meeting-cap' }
          }
          let invitations = meeting.invitees.filter(
            (invitee) => invitee.email !== meeting.organiser,
          )
          let sent = await noticesSince(transaction, meeting.organiser, dayStart)
          if (sent + invitations.length > NOTICES_PER_DAY) {
            return { remaining: Math.max(0, NOTICES_PER_DAY - sent), status: 'notice-cap' }
          }

          let key = newKey()
          await transaction.create(meetings, {
            are_votes_visible: meeting.areVotesVisible,
            created_at: stamp(meeting.at),
            deadline: meeting.deadline.toString(),
            description: meeting.description,
            duration_minutes: meeting.durationMinutes,
            has_meet: meeting.hasMeet,
            key,
            organiser_email: meeting.organiser,
            place: meeting.place,
            state: 'voting',
            submission_key: meeting.submissionKey,
            title: meeting.title,
          })
          if (meeting.hasOpenLink) await insertLink(transaction, key, meeting.at)
          await insertSlots(transaction, key, meeting.slots)
          let { invitees, organiser } = meeting
          let pending = await addInvitees(transaction, { at: meeting.at, invitees, key, organiser })
          return { invitations: pending, key, status: 'created' }
        }),
      )
    },

    async dismissAccountPrompt({ at, inviteeId, key }) {
      await oneAtATime(database, () =>
        database.updateMany(
          inviteesTable,
          { prompt_dismissed_at: stamp(at) },
          {
            where: and(
              eq(inviteesTable.id, inviteeId),
              eq(inviteesTable.meeting_key, key),
              isNull(inviteesTable.prompt_dismissed_at),
            ),
          },
        ),
      )
    },

    edit({ at, dropping, form, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<EditResult> => {
          if ((await stateIn(transaction, key, at)) !== 'voting') return { status: 'not-voting' }
          if (await hasLiveEvent(transaction, key, dropping)) return { status: 'confirming' }
          let meeting = await foundMeeting(transaction, key)
          let current = await readEditable(transaction, meeting)
          let check = planEdit(current, form, at)
          if (check.status !== 'planned') return check

          let { plan } = check
          let organiser = meeting.organiser_email
          let removed = current.slots.filter((slot) => plan.removed.includes(slot.id))
          let isChangingDates = plan.added.length > 0 || removed.length > 0
          let voters = isChangingDates
            ? await votersLosing(transaction, key, organiser, removed)
            : []
          let sent = await noticesSince(transaction, organiser, startOfPragueDay(at))
          if (voters.length > 0 && sent + voters.length > NOTICES_PER_DAY) {
            return {
              recipients: voters.length,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          if (dropping !== null) await dropAttempt(transaction, key, dropping)
          await transaction.update(
            meetings,
            { key },
            {
              are_votes_visible: plan.areVotesVisible,
              deadline: plan.deadline.toString(),
              description: plan.description,
              duration_minutes: plan.durationMinutes,
              place: plan.place,
              title: plan.title,
            },
          )
          await transaction.deleteMany(slotsTable, {
            where: and(eq(slotsTable.meeting_key, key), inList(slotsTable.id, plan.removed)),
          })
          await insertSlots(transaction, key, plan.added)

          let changes: PendingChange[] = []
          for (let voter of voters) {
            let { email, inviteeId, isGuest, keepsVote } = voter
            let notice = { at, email, inviteeId, isGuest, key, organiser }
            let pending = await writeNotice(transaction, { ...notice, kind: 'dates-changed' })
            changes.push({ ...pending, keepsVote, removed: voter.removed })
          }
          return { added: plan.added, changes, status: 'saved' }
        }),
      )
    },

    invite({ at, dropping, invitees, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<InviteResult> => {
          if ((await stateIn(transaction, key, at)) !== 'voting') return { status: 'not-voting' }
          if (await hasLiveEvent(transaction, key, dropping)) return { status: 'confirming' }

          let found = await transaction.findMany(inviteesTable, { where: { meeting_key: key } })
          let invited = new Set(found.map((invitee) => invitee.email))
          let added = invitees.filter((invitee) => !invited.has(invitee.email))
          if (invited.size + added.length > MAX_INVITEES) {
            return { room: Math.max(0, MAX_INVITEES - invited.size), status: 'too-many' }
          }
          let { organiser_email: organiser } = await foundMeeting(transaction, key)
          let sent = await noticesSince(transaction, organiser, startOfPragueDay(at))
          if (added.length > 0 && sent + added.length > NOTICES_PER_DAY) {
            return {
              recipients: added.length,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          if (dropping !== null) await dropAttempt(transaction, key, dropping)
          return {
            invitations: await addInvitees(transaction, { at, invitees: added, key, organiser }),
            skipped: invitees.length - added.length,
            status: 'invited',
          }
        }),
      )
    },

    /* An event deleted in the calendar stops being news once voting runs again (`14b`). */
    extend({ at, deadline, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let isMoved = await move(transaction, key, 'voting', at, {
            deadline: deadline.toString(),
          })
          if (!isMoved) return 'not-pick'
          await transaction.deleteMany(calendarEvents, {
            where: and(eq(calendarEvents.meeting_key, key), notNull(calendarEvents.deleted_at)),
          })
          return 'extended'
        }),
      )
    },

    remind({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<RemindResult> => {
          if ((await stateIn(transaction, key, at)) !== 'voting') return { status: 'not-voting' }

          let lastAt = await lastReminderAt(transaction, key)
          if (lastAt !== null && Temporal.Instant.compare(at, lastAt.add(REMINDER_INTERVAL)) < 0) {
            return { lastAt, status: 'too-soon' }
          }

          let { organiser_email: organiser } = await foundMeeting(transaction, key)
          let without = (await inviteesOf(transaction, key)).filter(
            (invitee) => invitee.votedAt === null && invitee.email !== organiser,
          )
          if (without.length === 0) return { status: 'nobody' }
          let sent = await noticesSince(transaction, organiser, startOfPragueDay(at))
          if (sent + without.length > NOTICES_PER_DAY) {
            return {
              recipients: without.length,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          let reminders: PendingEmail[] = []
          for (let invitee of without) {
            reminders.push(
              await writeNotice(transaction, {
                at,
                email: invitee.email,
                inviteeId: invitee.id,
                isGuest: invitee.kind === 'guest',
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
      let meeting = await database.find(meetings, { key })
      let sent =
        meeting === null
          ? 0
          : await noticesSince(database, meeting.organiser_email, startOfPragueDay(at))
      return { lastAt, remaining: Math.max(0, NOTICES_PER_DAY - sent) }
    },

    removeJoined({ at, inviteeId, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if ((await stateIn(transaction, key, at)) !== 'voting') return 'not-voting'
          let joined = await transaction.findOne(inviteesTable, {
            where: { arrived_via: 'open-link', id: inviteeId, meeting_key: key },
          })
          if (joined === null) return 'not-joined'

          await transaction.delete(inviteesTable, inviteeId)
          await transaction.deleteMany(pendingVotes, {
            where: and(
              eq(pendingVotes.email, joined.email),
              inList(pendingVotes.open_link_id, await linkIdsOf(transaction, key)),
            ),
          })
          return 'removed'
        }),
      )
    },

    vote({ at, choices, inviteeId, key, name }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<VoteResult> => {
          if ((await stateIn(transaction, key, at)) !== 'voting') return 'not-voting'

          let invitee = await transaction.findOne(inviteesTable, {
            where: { id: inviteeId, meeting_key: key },
          })
          if (invitee === null) return 'unknown-invitee'

          let own = new Set((await slotsOf(transaction, key)).map((slot) => slot.id))
          for (let slotId of choices.keys()) {
            if (!own.has(slotId)) return 'unknown-slot'
          }

          await writeVote(transaction, inviteeId, choices, at)
          if (name !== undefined) {
            await transaction.updateMany(
              invitedPeople,
              { name },
              { where: { email: invitee.email, kind: 'guest' } },
            )
          }
          return 'saved'
        }),
      )
    },

    async find(key, at) {
      let row = await database.find(meetings, { key })
      if (row === null) return null

      let [slots, invitees, votes, openLink, events] = await Promise.all([
        slotsOf(database, key),
        inviteesOf(database, key),
        votesOf(database, key),
        holdingLink(database, key),
        eventsOf(database, key),
      ])

      return {
        areVotesVisible: row.are_votes_visible,
        cancelledAt: row.cancelled_at === null ? null : Temporal.Instant.from(row.cancelled_at),
        confirmedEvent: events.event,
        createdAt: Temporal.Instant.from(row.created_at),
        deadline: Temporal.PlainDate.from(row.deadline),
        deletedEvent: events.deleted,
        description: row.description,
        durationMinutes: row.duration_minutes,
        hasMeet: row.has_meet,
        invitees,
        isAbandoned: row.is_abandoned,
        key,
        openLink,
        organiser: row.organiser_email,
        place: row.place,
        slots,
        state: stateOf(row, pragueDate(at)),
        title: row.title,
        votes,
      }
    },
  }
}
