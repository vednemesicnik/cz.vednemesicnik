import { randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { StoredEvent } from '../calendar/calendar.server.ts'
import { isOnProposedDate } from '../domain/date-change.ts'
import { parseStamp, pragueDate, pragueInstant, stamp } from '../domain/time.ts'
import { type CancelAttempt, cancelAttemptOf, DELETE_PENDING } from './event-delete.server.ts'
import { endDetailChanges } from './event-detail-changes.server.ts'
import { move, stateIn } from './meeting-moves.server.ts'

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
  write: (db: Database) => Promise<void>,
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

function wallClock(time: Temporal.PlainDateTime): string {
  return time.toString({ smallestUnit: 'minute' })
}

function calendarOf(row: Record<string, unknown>): EventCalendar {
  return { id: String(row['calendar_id'] ?? ''), name: String(row['calendar_name']) }
}

function attemptOf(row: Record<string, unknown>): Attempt {
  return {
    calendar: calendarOf(row),
    endsAt: Temporal.PlainDateTime.from(String(row['ends_at'])),
    eventId: String(row['event_id']),
    hasMeet: row['has_meet'] === 1,
    requestId: String(row['request_id']),
    slotId: typeof row['slot_id'] === 'string' ? row['slot_id'] : null,
    startsAt: Temporal.PlainDateTime.from(String(row['starts_at'])),
  }
}

function sentAttemptOf(row: Record<string, unknown>): SentAttempt {
  return {
    ...attemptOf(row),
    attemptedAt: parseStamp(row['attempted_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
  }
}

/**
 * The confirmed event and the tombstone of meeting `key`, as the meeting's page reads them; a
 * pending attempt is neither.
 */
export async function eventsOf(
  database: Database,
  key: string,
): Promise<{ deleted: DeletedEvent | null; event: ConfirmedEvent | null }> {
  let found = await database.exec(
    sql`SELECT * FROM calendar_events
      WHERE meeting_key = ${key} AND (status = 'created' OR deleted_at IS NOT NULL)
      ORDER BY rowid DESC`,
  )
  let event: ConfirmedEvent | null = null
  let deleted: DeletedEvent | null = null
  for (let row of found.rows ?? []) {
    let startsAt = Temporal.PlainDateTime.from(String(row['starts_at']))
    let endsAt = Temporal.PlainDateTime.from(String(row['ends_at']))
    let deletedAt = parseStamp(row['deleted_at'])
    let slotId = typeof row['slot_id'] === 'string' ? row['slot_id'] : null
    if (deletedAt !== null) {
      deleted ??= { deletedAt, endsAt, slotId, startsAt }
    } else {
      event = {
        calendar: calendarOf(row),
        cancelAttempt: cancelAttemptOf(row),
        confirmedAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
        endsAt,
        etag: typeof row['etag'] === 'string' ? row['etag'] : null,
        eventId: String(row['event_id']),
        hasMeet: row['has_meet'] === 1,
        htmlLink: typeof row['html_link'] === 'string' ? row['html_link'] : null,
        isMoved: row['is_moved'] === 1,
        meetLink: typeof row['meet_link'] === 'string' ? row['meet_link'] : null,
        slotId,
        startsAt,
      }
    }
  }
  return { deleted, event }
}

/**
 * Whether meeting `key` has a live attempt or event other than `dropping`, read inside the
 * caller's transaction: a write that would contradict it waits (`settle` in
 * `calendar/confirm-date.server.ts`).
 */
export async function hasLiveEvent(
  db: Database,
  key: string,
  dropping: AttemptSent | null,
): Promise<boolean> {
  let live = await db.exec(
    sql`SELECT status, event_id, attempted_at FROM calendar_events
      WHERE meeting_key = ${key} AND deleted_at IS NULL`,
  )
  return (live.rows ?? []).some(
    (row) =>
      dropping === null ||
      row['status'] !== 'pending' ||
      row['event_id'] !== dropping.eventId ||
      row['attempted_at'] !== stamp(dropping.attemptedAt),
  )
}

/** Drops one sending of an attempt, inside the caller's transaction. */
export async function dropAttempt(db: Database, key: string, sent: AttemptSent): Promise<void> {
  await db.exec(
    sql`DELETE FROM calendar_events
      WHERE meeting_key = ${key} AND event_id = ${sent.eventId} AND status = 'pending'
        AND attempted_at = ${stamp(sent.attemptedAt)}`,
  )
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
        database.transaction(async (db): Promise<BeginResult> => {
          let state = await stateIn(db, key, at)
          if (state !== 'voting' && state !== 'pick') return { status: 'not-open' }

          let live = await db.exec(
            sql`SELECT * FROM calendar_events WHERE meeting_key = ${key} AND deleted_at IS NULL`,
          )
          let row = live.rows?.[0]
          if (row !== undefined) {
            if (row['status'] !== 'pending') return { status: 'not-open' }
            let earlier = sentAttemptOf(row)
            if (Temporal.Instant.compare(at, earlier.attemptedAt.add(IN_FLIGHT)) < 0) {
              return { status: 'in-flight' }
            }
            if (row['event_id'] !== retaking) return { attempt: earlier, status: 'pending' }
            if (Temporal.Instant.compare(pragueInstant(earlier.startsAt), at) > 0) {
              await db.exec(
                sql`UPDATE calendar_events SET attempted_at = ${stamp(at)}
                  WHERE meeting_key = ${key} AND event_id = ${earlier.eventId}
                    AND status = 'pending'`,
              )
              return { attempt: earlier, status: 'started' }
            }
            await db.exec(
              sql`DELETE FROM calendar_events
                WHERE meeting_key = ${key} AND event_id = ${earlier.eventId} AND status = 'pending'`,
            )
          }

          let slot = await db.exec(
            sql`SELECT slots.starts_at, meetings.duration_minutes
              FROM slots JOIN meetings ON meetings.key = slots.meeting_key
              WHERE slots.id = ${slotId} AND slots.meeting_key = ${key}`,
          )
          let startsAtText = slot.rows?.[0]?.['starts_at']
          if (typeof startsAtText !== 'string') return { status: 'unknown-slot' }
          let startsAt = Temporal.PlainDateTime.from(startsAtText)
          if (Temporal.Instant.compare(pragueInstant(startsAt), at) <= 0) {
            return { status: 'begun' }
          }

          let attempt: Attempt = {
            calendar: { id: calendar.id, name: calendar.name },
            endsAt: startsAt.add({ minutes: Number(slot.rows?.[0]?.['duration_minutes']) }),
            eventId: newEventId(),
            hasMeet,
            requestId: newKey(),
            slotId,
            startsAt,
          }
          await db.exec(
            sql`INSERT INTO calendar_events (id, meeting_key, slot_id, calendar, calendar_id,
                calendar_name, event_id, request_id, status, starts_at, ends_at, has_meet,
                attempted_at)
              VALUES (${newRowId()}, ${key}, ${slotId}, 'association', ${calendar.id}, ${calendar.name},
                ${attempt.eventId}, ${attempt.requestId}, 'pending', ${wallClock(attempt.startsAt)}, ${wallClock(attempt.endsAt)},
                ${hasMeet ? 1 : 0}, ${stamp(at)})`,
          )
          return { attempt, status: 'started' }
        }),
      )
    },

    drop(key, eventId) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`DELETE FROM calendar_events
            WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'pending'`,
        )
      })
    },

    finish({ at, event, key }) {
      return unlessNotMoved(database, async (db) => {
        let updated = await db.exec(
          sql`UPDATE calendar_events SET status = 'created',
                etag = ${event.etag}, html_link = ${event.htmlLink}, meet_link = ${event.meetLink},
                starts_at = ${wallClock(event.start)}, ends_at = ${wallClock(event.end)},
                created_at = ${stamp(at)}
              WHERE meeting_key = ${key} AND event_id = ${event.eventId} AND status = 'pending'
                AND deleted_at IS NULL`,
        )
        if ((updated.affectedRows ?? 0) === 0) throw NOT_MOVED
        await db.exec(
          sql`DELETE FROM calendar_events
              WHERE meeting_key = ${key} AND deleted_at IS NOT NULL`,
        )
        let today = pragueDate(at).toString()
        let isMoved = await move(
          db,
          key,
          'confirmed',
          at,
          sql`, deadline = MIN(deadline, ${today})`,
        )
        if (!isMoved) throw NOT_MOVED
      })
    },

    async hadOpenLink(key) {
      let found = await database.exec(
        sql`SELECT 1 FROM open_links WHERE meeting_key = ${key} LIMIT 1`,
      )
      return (found.rows ?? []).length > 0
    },

    async pending(key) {
      let found = await database.exec(
        sql`SELECT * FROM calendar_events
          WHERE meeting_key = ${key} AND status = 'pending' AND deleted_at IS NULL`,
      )
      let row = found.rows?.[0]
      return row === undefined ? null : sentAttemptOf(row)
    },

    async takeBack({ attemptedAt, eventId, key, resentAt }) {
      await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE calendar_events SET attempted_at = ${stamp(attemptedAt)}
            WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'pending'
              AND attempted_at = ${stamp(resentAt)}`,
        ),
      )
    },

    takeFound({ event, key, previousEtag }) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let start = wallClock(event.start)
          let end = wallClock(event.end)
          let proposed = await db.exec(
            sql`SELECT slots.id, meetings.duration_minutes
              FROM slots JOIN meetings ON meetings.key = slots.meeting_key
              WHERE slots.meeting_key = ${key} AND slots.starts_at = ${start}`,
          )
          let date = proposed.rows?.[0]
          let isOnDate =
            date !== undefined &&
            isOnProposedDate(
              { endsAt: event.end, startsAt: event.start },
              event.start,
              Number(date['duration_minutes']),
            )
          let chosen = isOnDate
            ? sql`slot_id = ${String(date!['id'])}, is_moved = 0`
            : sql`is_moved = CASE WHEN starts_at <> ${start} OR ends_at <> ${end}
                THEN 1 ELSE is_moved END`
          let updated = await db.exec(
            sql`UPDATE calendar_events SET ${chosen},
                starts_at = ${start}, ends_at = ${end}, etag = ${event.etag},
                html_link = ${event.htmlLink}, meet_link = ${event.meetLink}
              WHERE meeting_key = ${key} AND event_id = ${event.eventId} AND status = 'created'
                AND deleted_at IS NULL AND etag IS ${previousEtag}`,
          )
          /* With the `etag`, which answers `unchanged` from now on: the texts cannot come later. */
          if ((updated.affectedRows ?? 0) > 0 && event.etag !== previousEtag) {
            await endDetailChanges(db, { changeId: event.changeId, eventId: event.eventId, key })
          }
        }),
      )
    },

    tombstone({ at, eventId, key }) {
      return unlessNotMoved(database, async (db) => {
        let marked = await db.exec(
          sql`UPDATE calendar_events SET deleted_at = ${stamp(at)}
              WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'created'
                AND deleted_at IS NULL AND NOT ${DELETE_PENDING}`,
        )
        if ((marked.affectedRows ?? 0) === 0) throw NOT_MOVED
        let isMoved = await move(db, key, 'pick', at)
        if (!isMoved) throw NOT_MOVED
      })
    },

    async toRead() {
      let found = await database.exec(
        sql`SELECT meetings.key, calendar_events.status FROM meetings
          JOIN calendar_events ON calendar_events.meeting_key = meetings.key
          WHERE calendar_events.deleted_at IS NULL
            AND (meetings.state = 'confirmed' OR calendar_events.status = 'pending')
          ORDER BY calendar_events.starts_at, meetings.key`,
      )
      let keysOf = (status: string) =>
        (found.rows ?? [])
          .filter((row) => row['status'] === status)
          .map((row) => String(row['key']))
      return { confirmed: keysOf('created'), pending: keysOf('pending') }
    },
  }
}
