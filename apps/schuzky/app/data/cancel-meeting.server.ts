import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { type AttemptSent, dropAttempt, hasLiveEvent } from './calendar-events.server.ts'
import { DELETE_PENDING } from './event-delete.server.ts'
import { move, stateIn } from './meeting-moves.server.ts'
import type { PendingEmail, WriteNotice } from './meetings.server.ts'

export type CancelResult =
  /** `cancellations` is empty when the meeting invites nobody but its organiser. */
  | { cancellations: PendingEmail[]; status: 'cancelled' }
  /** An attempt to confirm stands that the caller has not settled. */
  | { status: 'confirming' }
  /** The meeting neither votes nor waits for its date. */
  | { status: 'not-open' }

export type CancelChange = {
  at: Temporal.Instant
  /** The attempt to confirm that `settle` found to have come to nothing. */
  dropping: AttemptSent | null
  key: string
}

export type CancellationFinish = {
  at: Temporal.Instant
  eventId: string
  key: string
  /**
   * How the event is known to be gone: the delete sent at `sentAt` deleted it, or found it `gone`
   * with no earlier one unanswered, or a later `read` found it deleted.
   */
  known: 'deleted' | 'gone' | 'read'
  sentAt: Temporal.Instant
}

export type FinishResult =
  /** `cancellations` are the app's e-mails, none where Google has told the guests. */
  | { cancellations: PendingEmail[]; status: 'cancelled'; toldBy: 'app' | 'calendar' }
  /** The meeting or its event moved on first; a `read` finds so a delete sent again as well. */
  | { status: 'not-open' }

/**
 * Cancels a meeting that votes or waits for its date, for good (`14q`): the dates, the votes and a
 * deleted event's date stay. Everybody invited but the organiser gets one cancellation e-mail, a
 * guest with a new personal link beside those they have. The daily cap does not hold it back,
 * since people would otherwise come to a meeting that does not take place; its e-mails count in
 * the cap like any other.
 */
export function cancelMeeting(
  database: Database,
  { at, dropping, key }: CancelChange,
  writeNotice: WriteNotice,
): Promise<CancelResult> {
  return oneAtATime(database, () =>
    database.transaction(async (db): Promise<CancelResult> => {
      /* Asked before the move, which would take a confirmed meeting too and leave its event in
         the calendar. */
      let state = await stateIn(db, key, at)
      if (state !== 'voting' && state !== 'pick') return { status: 'not-open' }
      if (await hasLiveEvent(db, key, dropping)) return { status: 'confirming' }

      if (dropping !== null) await dropAttempt(db, key, dropping)
      await move(db, key, 'cancelled', at, sql`, cancelled_at = ${stamp(at)}`)
      return {
        cancellations: await writeCancellations(db, key, at, writeNotice),
        status: 'cancelled',
      }
    }),
  )
}

/**
 * Cancels a confirmed meeting whose event is gone from the calendar, for good, and keeps the event's
 * row for the date the meeting had. Google has told the guests, so nobody gets an e-mail but after
 * `gone` without another delete: somebody deleted the event in the calendar, maybe silently.
 *
 * A reader may finish the cancellation while the request that sent the delete still waits. That
 * request then finds the meeting cancelled, and the e-mails it alone knows of are written all the
 * same.
 */
export function finishCancellation(
  database: Database,
  { at, eventId, key, known, sentAt }: CancellationFinish,
  writeNotice: WriteNotice,
): Promise<FinishResult> {
  return oneAtATime(database, () =>
    database.transaction(async (db): Promise<FinishResult> => {
      let found = await db.exec(
        sql`SELECT delete_sent_at, deleted_at, ${DELETE_PENDING} AS is_pending FROM calendar_events
          WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'created'`,
      )
      let row = found.rows?.[0]
      if (row === undefined) return { status: 'not-open' }
      let isLastSent = row['delete_sent_at'] === stamp(sentAt)
      let state = await stateIn(db, key, at)
      if (state === 'confirmed' && row['deleted_at'] === null) {
        if (known === 'read' && !(isLastSent && row['is_pending'] === 1)) {
          return { status: 'not-open' }
        }
        await db.exec(
          sql`UPDATE calendar_events SET deleted_at = ${stamp(at)}
            WHERE meeting_key = ${key} AND event_id = ${eventId}`,
        )
        await move(db, key, 'cancelled', at, sql`, cancelled_at = ${stamp(sentAt)}`)
      } else if (state !== 'cancelled' || known === 'read') {
        return { status: 'not-open' }
      }

      if (known !== 'gone' || !isLastSent) {
        return { cancellations: [], status: 'cancelled', toldBy: 'calendar' }
      }
      let cancellations = await writeCancellations(db, key, at, writeNotice)
      return { cancellations, status: 'cancelled', toldBy: 'app' }
    }),
  )
}

/** Writes one cancellation e-mail for everybody invited but the organiser, inside the caller's transaction. */
async function writeCancellations(
  db: Database,
  key: string,
  at: Temporal.Instant,
  writeNotice: WriteNotice,
): Promise<PendingEmail[]> {
  let found = await db.exec(
    sql`SELECT invitees.id, invitees.email, people.kind, meetings.organiser_email
      FROM invitees JOIN people ON people.email = invitees.email
      JOIN meetings ON meetings.key = invitees.meeting_key
      WHERE meetings.key = ${key} AND invitees.email <> meetings.organiser_email
      ORDER BY invitees.rowid`,
  )
  let cancellations: PendingEmail[] = []
  for (let row of found.rows ?? []) {
    cancellations.push(
      await writeNotice(db, {
        at,
        email: String(row['email']),
        inviteeId: String(row['id']),
        isGuest: row['kind'] === 'guest',
        key,
        kind: 'cancellation',
        organiser: String(row['organiser_email']),
      }),
    )
  }
  return cancellations
}
