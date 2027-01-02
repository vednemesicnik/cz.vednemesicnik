import { randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { and, eq, isNull, notNull, or, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { StoredEvent } from '../calendar/calendar.server.ts'
import { isOnProposedDate } from '../domain/date-change.ts'
import { pragueDate, pragueInstant, stamp } from '../domain/time.ts'
import {
  type CancelAttempt,
  cancelAttemptOf,
  isLiveEvent,
  NO_DELETE_PENDING,
} from './event-delete.server.ts'
import { markGuestNews } from './guest-news-mark.server.ts'
import { endDetailChanges } from './event-detail-changes.server.ts'
import { move, stateIn } from './meeting-moves.server.ts'
import {
  calendarEvents,
  type CalendarEventsRow,
  meetings,
  openLinks,
  slots,
} from './schema.generated.ts'
import { wallClock } from './slots.server.ts'

/**
 * A meeting's event in the calendar (`architecture.md` § Confirming a date, § Keeping the event
 * honest): the attempt written before Google is called, the event once Google answered, and the
 * tombstone of an event deleted in the calendar. No Google call is made in here; every write runs
 * in `oneAtATime`, and the caller talks to Google between them.
 */

/**
 * How long an attempt may still be waiting for Google's answer: the adapter gives up well before it.
 * A pending attempt younger than this is in flight, and a second confirmation calls nothing.
 */
export const IN_FLIGHT = Temporal.Duration.from({ seconds: 60 })

/** Thrown inside a transaction whose meeting did not move, so its other writes roll back. */
const NOT_MOVED = new Error('The meeting did not move.')

/** Runs `write` as one transaction that rolls back whole when it throws `NOT_MOVED`. */
async function unlessNotMoved(
  database: Database,
  write: (transaction: Database) => Promise<void>,
): Promise<boolean> {
  try {
    await oneAtATime(database, () => database.transaction(write))
    return true
  } catch (error) {
    if (error === NOT_MOVED) return false
    throw error
  }
}

/**
 * How long after an attempt Google may still make its event: past it, an event that is missing
 * never was made, and a write that would contradict the attempt may drop it (log 0135).
 */
export const ATTEMPT_SETTLES_AFTER = Temporal.Duration.from({ minutes: 5 })

/** The calendar an event is in, or was asked for in: the picked one at that time. */
export type EventCalendar = {
  /** Google's id of it. */
  id: string
  name: string
}

/** What an attempt asks Google for, as written before the call. */
export type Attempt = {
  calendar: EventCalendar
  endsAt: Temporal.PlainDateTime
  eventId: string
  hasMeet: boolean
  requestId: string
  slotId: string | null
  startsAt: Temporal.PlainDateTime
}

/** An attempt with when it was last sent. */
export type SentAttempt = Attempt & { attemptedAt: Temporal.Instant }

/** A confirmed meeting's event as the page draws it (`14e`). */
export type ConfirmedEvent = {
  calendar: EventCalendar
  /** The last attempt to cancel the meeting by deleting the event (`14s`); `null` for none. */
  cancelAttempt: CancelAttempt | null
  confirmedAt: Temporal.Instant
  endsAt: Temporal.PlainDateTime
  etag: string | null
  eventId: string
  hasMeet: boolean
  htmlLink: string | null
  /** Somebody moved the event in the calendar to a time nobody proposed (_změněno v kalendáři_). */
  isMoved: boolean
  meetLink: string | null
  /**
   * The proposed date the event stands on, or the last one it stood on once it `isMoved`; `null`
   * once that date is gone.
   */
  slotId: string | null
  startsAt: Temporal.PlainDateTime
}

/**
 * An event deleted in the calendar, kept until a date is confirmed again or voting extended, and
 * for good once the meeting is cancelled.
 */
export type DeletedEvent = {
  deletedAt: Temporal.Instant
  endsAt: Temporal.PlainDateTime
  /** The proposed date it last stood on; `null` once that date is gone. */
  slotId: string | null
  startsAt: Temporal.PlainDateTime
}

/**
 * Where a confirmation may start. `started` wrote a new attempt; `pending` found an earlier one,
 * which the caller resolves first; `in-flight` found one still waiting on Google; `not-open` found
 * the meeting neither voting nor waiting for its date; `unknown-slot` a date it does not propose;
 * `begun` a date whose start has come.
 */
export type BeginResult =
  | { attempt: SentAttempt; status: 'pending' }
  | { attempt: Attempt; status: 'started' }
  | { status: 'begun' | 'in-flight' | 'not-open' | 'unknown-slot' }

/**
 * One sending of an attempt, so that dropping it never drops a later one: sending it again keeps
 * the event's id and changes the time.
 */
export type AttemptSent = { attemptedAt: Temporal.Instant; eventId: string }

export type CalendarEventStore = {
  /**
   * Writes a pending attempt for `slotId` before Google is called, in one guarded transaction:
   * the meeting reads voting or waiting for its date, the date is its own and still to come, and
   * no attempt or event of the meeting is live.
   */
  begin(attempt: {
    at: Temporal.Instant
    /** Where the event goes; an attempt sent again goes where it was sent first. */
    calendar: EventCalendar
    hasMeet: boolean
    key: string
    /**
     * The pending attempt to send again, whose id Google has never held: it is asked for again
     * exactly as it was (its calendar, its date, its Meet, its id), so an insert of it still on its way lands as
     * the same event. Not while another request has just sent it again (`in-flight`), and not once
     * its date has begun, when a new attempt takes the date asked for now.
     */
    retaking?: string
    slotId: string
  }): Promise<BeginResult>
  /** Removes an attempt that Google refused or that turned out never to exist. */
  drop(key: string, eventId: string): Promise<void>
  /**
   * Takes back that the attempt was sent again at `resentAt`, which Google refused: it waits for
   * the answer to its sending at `attemptedAt`, as before.
   */
  takeBack(refused: {
    attemptedAt: Temporal.Instant
    eventId: string
    key: string
    resentAt: Temporal.Instant
  }): Promise<void>
  /**
   * Records the event Google answered with and confirms the meeting in one transaction; voting
   * ends that day when it would have ended later, and an earlier tombstone goes. `false` when the
   * attempt is gone or the meeting moved on first.
   */
  finish(finished: { at: Temporal.Instant; event: StoredEvent; key: string }): Promise<boolean>
  /** Whether the meeting has ever had an open link, revoked or not (#1371). */
  hadOpenLink(key: string): Promise<boolean>
  /** The meeting's pending attempt, if any. */
  pending(key: string): Promise<SentAttempt | null>
  /**
   * Takes the event as the calendar holds it, read or just changed: its times, links and `etag`,
   * written only over the `etag` it was read or changed with, so two readers write once. An event
   * exactly on a proposed date has that date chosen, whoever moved it there; at any other time than
   * stored it is moved, and the date it last stood on stays the chosen one. The organiser's last
   * change of the texts that the event carries is written into the meeting with it.
   */
  takeFound(found: { event: StoredEvent; key: string; previousEtag: string | null }): Promise<void>
  /**
   * Marks the confirmed event deleted in the calendar and moves the meeting back to _Vyberte
   * termín_, in one transaction. `false` when another reader did it first, or while the
   * organiser's own delete of the event waits for its answer: such an event ends the meeting.
   */
  tombstone(gone: { at: Temporal.Instant; eventId: string; key: string }): Promise<boolean>
  /**
   * The meetings whose event the app may not know as it is: every confirmed one, and every one with
   * an attempt to confirm that has no answer.
   */
  toRead(): Promise<{ confirmed: string[]; pending: string[] }>
}

/** An event id Google takes: 20 random bytes in base32hex (`0-9a-v`), 32 characters. */
export function newEventId(): string {
  return BigInt(`0x${randomBytes(20).toString('hex')}`)
    .toString(32)
    .padStart(32, '0')
}

/** An event written before the app kept its calendar's id reads as one with none. */
function calendarOf(row: CalendarEventsRow): EventCalendar {
  return { id: row.calendar_id ?? '', name: row.calendar_name }
}

function sentAttemptOf(row: CalendarEventsRow): SentAttempt {
  return {
    attemptedAt: Temporal.Instant.from(row.attempted_at),
    calendar: calendarOf(row),
    endsAt: Temporal.PlainDateTime.from(row.ends_at),
    eventId: row.event_id,
    hasMeet: row.has_meet,
    requestId: row.request_id,
    slotId: row.slot_id,
    startsAt: Temporal.PlainDateTime.from(row.starts_at),
  }
}

function confirmedEventOf(row: CalendarEventsRow): ConfirmedEvent {
  /* `finish` writes the two together. */
  if (row.created_at === null) throw new Error('An event is made with no time it was made at.')
  return {
    calendar: calendarOf(row),
    cancelAttempt: cancelAttemptOf(row),
    confirmedAt: Temporal.Instant.from(row.created_at),
    endsAt: Temporal.PlainDateTime.from(row.ends_at),
    etag: row.etag,
    eventId: row.event_id,
    hasMeet: row.has_meet,
    htmlLink: row.html_link,
    isMoved: row.is_moved,
    meetLink: row.meet_link,
    slotId: row.slot_id,
    startsAt: Temporal.PlainDateTime.from(row.starts_at),
  }
}

function deletedEventOf(row: CalendarEventsRow, deletedAt: string): DeletedEvent {
  return {
    deletedAt: Temporal.Instant.from(deletedAt),
    endsAt: Temporal.PlainDateTime.from(row.ends_at),
    slotId: row.slot_id,
    startsAt: Temporal.PlainDateTime.from(row.starts_at),
  }
}

/** The pending attempt `eventId` of meeting `key`. */
function isAttempt(key: string, eventId: string) {
  return and(
    eq(calendarEvents.meeting_key, key),
    eq(calendarEvents.event_id, eventId),
    eq(calendarEvents.status, 'pending'),
  )
}

/**
 * The confirmed event and the tombstone of meeting `key`, as the meeting's page reads them; a
 * pending attempt is neither.
 */
export async function eventsOf(
  database: Database,
  key: string,
): Promise<{ deleted: DeletedEvent | null; event: ConfirmedEvent | null }> {
  /* In SQL, because the builder has no `rowid`, which tells the newest tombstone. */
  let found = await database.exec(
    sql`SELECT * FROM calendar_events
      WHERE meeting_key = ${key} AND (status = 'created' OR deleted_at IS NOT NULL)
      ORDER BY rowid DESC`,
  )
  let event: ConfirmedEvent | null = null
  let deleted: DeletedEvent | null = null
  for (let row of readTableRows(calendarEvents, found)) {
    if (row.deleted_at !== null) deleted ??= deletedEventOf(row, row.deleted_at)
    else event = confirmedEventOf(row)
  }
  return { deleted, event }
}

/**
 * Whether meeting `key` has a live attempt or event other than `dropping`, read inside the
 * caller's transaction: a write that would contradict it waits (`settle` in
 * `calendar/confirm-date.server.ts`).
 */
export async function hasLiveEvent(
  transaction: Database,
  key: string,
  dropping: AttemptSent | null,
): Promise<boolean> {
  let row = await liveRow(transaction, key)
  if (row === null) return false
  return (
    dropping === null ||
    row.status !== 'pending' ||
    row.event_id !== dropping.eventId ||
    row.attempted_at !== stamp(dropping.attemptedAt)
  )
}

/** The attempt or the event of meeting `key` that is not a tombstone; there is one at most. */
function liveRow(database: Database, key: string): Promise<CalendarEventsRow | null> {
  return database.findOne(calendarEvents, {
    where: and(eq(calendarEvents.meeting_key, key), isNull(calendarEvents.deleted_at)),
  })
}

/** Drops one sending of an attempt, inside the caller's transaction. */
export async function dropAttempt(
  transaction: Database,
  key: string,
  sent: AttemptSent,
): Promise<void> {
  await transaction.deleteMany(calendarEvents, {
    where: and(
      isAttempt(key, sent.eventId),
      eq(calendarEvents.attempted_at, stamp(sent.attemptedAt)),
    ),
  })
}

/**
 * The join condition for a meeting's confirmed event, as the overview reads it. A cancelled
 * meeting's may be a tombstone too (`dateHad`); a meeting never keeps a tombstone beside an event
 * created after it (`finish`), so the join finds one row at most.
 */
export const CONFIRMED_EVENT_JOIN = sql`LEFT JOIN calendar_events AS confirmed
  ON confirmed.meeting_key = meetings.key AND confirmed.status = 'created'
    AND (confirmed.deleted_at IS NULL OR meetings.state = 'cancelled')`

export function createCalendarEventStore(database: Database): CalendarEventStore {
  return {
    begin({ at, calendar, hasMeet, key, retaking, slotId }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<BeginResult> => {
          let state = await stateIn(transaction, key, at)
          if (state !== 'voting' && state !== 'pick') return { status: 'not-open' }

          let row = await liveRow(transaction, key)
          if (row !== null) {
            if (row.status !== 'pending') return { status: 'not-open' }
            let earlier = sentAttemptOf(row)
            if (Temporal.Instant.compare(at, earlier.attemptedAt.add(IN_FLIGHT)) < 0) {
              return { status: 'in-flight' }
            }
            if (row.event_id !== retaking) return { attempt: earlier, status: 'pending' }
            if (Temporal.Instant.compare(pragueInstant(earlier.startsAt), at) > 0) {
              await transaction.update(calendarEvents, row.id, { attempted_at: stamp(at) })
              return { attempt: earlier, status: 'started' }
            }
            await transaction.delete(calendarEvents, row.id)
          }

          let slot = await transaction.findOne(slots, { where: { id: slotId, meeting_key: key } })
          let meeting = await transaction.find(meetings, { key })
          if (slot === null || meeting === null) return { status: 'unknown-slot' }
          let startsAt = Temporal.PlainDateTime.from(slot.starts_at)
          if (Temporal.Instant.compare(pragueInstant(startsAt), at) <= 0) {
            return { status: 'begun' }
          }

          let attempt: Attempt = {
            calendar: { id: calendar.id, name: calendar.name },
            endsAt: startsAt.add({ minutes: meeting.duration_minutes }),
            eventId: newEventId(),
            hasMeet,
            requestId: newKey(),
            slotId,
            startsAt,
          }
          await transaction.create(calendarEvents, {
            attempted_at: stamp(at),
            calendar: 'association',
            calendar_id: calendar.id,
            calendar_name: calendar.name,
            ends_at: wallClock(attempt.endsAt),
            event_id: attempt.eventId,
            has_meet: hasMeet,
            id: newRowId(),
            meeting_key: key,
            request_id: attempt.requestId,
            slot_id: slotId,
            starts_at: wallClock(attempt.startsAt),
            status: 'pending',
          })
          return { attempt, status: 'started' }
        }),
      )
    },

    drop(key, eventId) {
      return oneAtATime(database, async () => {
        await database.deleteMany(calendarEvents, { where: isAttempt(key, eventId) })
      })
    },

    finish({ at, event, key }) {
      return unlessNotMoved(database, async (transaction) => {
        let updated = await transaction.updateMany(
          calendarEvents,
          {
            created_at: stamp(at),
            ends_at: wallClock(event.end),
            etag: event.etag,
            html_link: event.htmlLink,
            meet_link: event.meetLink,
            starts_at: wallClock(event.start),
            status: 'created',
          },
          { where: and(isAttempt(key, event.eventId), isNull(calendarEvents.deleted_at)) },
        )
        if (updated.affectedRows === 0) throw NOT_MOVED
        await transaction.deleteMany(calendarEvents, {
          where: and(eq(calendarEvents.meeting_key, key), notNull(calendarEvents.deleted_at)),
        })
        let meeting = await transaction.find(meetings, { key })
        if (meeting === null) throw NOT_MOVED
        let today = pragueDate(at).toString()
        let deadline = meeting.deadline < today ? meeting.deadline : today
        if (!(await move(transaction, key, 'confirmed', at, { deadline }))) throw NOT_MOVED
        await markGuestNews(transaction, key)
      })
    },

    async hadOpenLink(key) {
      return (await database.findOne(openLinks, { where: { meeting_key: key } })) !== null
    },

    async pending(key) {
      let row = await liveRow(database, key)
      return row?.status === 'pending' ? sentAttemptOf(row) : null
    },

    async takeBack({ attemptedAt, eventId, key, resentAt }) {
      await oneAtATime(database, () =>
        database.updateMany(
          calendarEvents,
          { attempted_at: stamp(attemptedAt) },
          {
            where: and(isAttempt(key, eventId), eq(calendarEvents.attempted_at, stamp(resentAt))),
          },
        ),
      )
    },

    takeFound({ event, key, previousEtag }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let row = await transaction.findOne(calendarEvents, {
            where: and(
              isLiveEvent({ eventId: event.eventId, key }),
              eq(calendarEvents.etag, previousEtag),
            ),
          })
          let meeting = await transaction.find(meetings, { key })
          if (row === null || meeting === null) return

          let start = wallClock(event.start)
          let end = wallClock(event.end)
          let slot = await transaction.findOne(slots, {
            where: { meeting_key: key, starts_at: start },
          })
          let isOnDate = isOnProposedDate(
            { endsAt: event.end, startsAt: event.start },
            event.start,
            meeting.duration_minutes,
          )
          let chosen = isOnDate ? slot : null
          let isAtAnotherTime = row.starts_at !== start || row.ends_at !== end
          await transaction.update(calendarEvents, row.id, {
            ends_at: end,
            etag: event.etag,
            html_link: event.htmlLink,
            is_moved: chosen === null && (row.is_moved || isAtAnotherTime),
            meet_link: event.meetLink,
            slot_id: chosen === null ? row.slot_id : chosen.id,
            starts_at: start,
          })
          if (isAtAnotherTime) await markGuestNews(transaction, key)
          /* With the `etag`, which answers `unchanged` from now on: the texts cannot come later. */
          if (event.etag !== previousEtag) {
            await endDetailChanges(transaction, {
              changeId: event.changeId,
              eventId: event.eventId,
              key,
            })
          }
        }),
      )
    },

    tombstone({ at, eventId, key }) {
      return unlessNotMoved(database, async (transaction) => {
        let marked = await transaction.updateMany(
          calendarEvents,
          { deleted_at: stamp(at) },
          { where: and(isLiveEvent({ eventId, key }), NO_DELETE_PENDING) },
        )
        if (marked.affectedRows === 0) throw NOT_MOVED
        if (!(await move(transaction, key, 'pick', at))) throw NOT_MOVED
        await markGuestNews(transaction, key)
      })
    },

    async toRead() {
      let found = await database
        .query(meetings)
        .join(calendarEvents, eq(calendarEvents.meeting_key, meetings.key))
        .where(
          and(
            isNull(calendarEvents.deleted_at),
            or(eq(meetings.state, 'confirmed'), eq(calendarEvents.status, 'pending')),
          ),
        )
        .orderBy(calendarEvents.starts_at)
        .orderBy(meetings.key)
        .select({ key: meetings.key, status: calendarEvents.status })
        .all()
      let keysOf = (status: CalendarEventsRow['status']) =>
        found.filter((row) => row.status === status).map((row) => row.key)
      return { confirmed: keysOf('created'), pending: keysOf('pending') }
    },
  }
}
