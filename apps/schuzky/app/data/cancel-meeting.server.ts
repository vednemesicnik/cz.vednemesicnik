import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { canCancel } from '../domain/meeting-state.ts'
import { stamp } from '../domain/time.ts'
import { type AttemptSent, dropAttempt, hasLiveEvent } from './calendar-events.server.ts'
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
      if (state === null || !canCancel(state)) return { status: 'not-open' }
      if (await hasLiveEvent(db, key, dropping)) return { status: 'confirming' }

      if (dropping !== null) await dropAttempt(db, key, dropping)
      await move(db, key, 'cancelled', at, sql`, cancelled_at = ${stamp(at)}`)
      let found = await db.exec(
        sql`SELECT invitees.id, invitees.email, people.kind, meetings.organiser_email
          FROM invitees JOIN people ON people.email = invitees.email
          JOIN meetings ON meetings.key = invitees.meeting_key
          WHERE meetings.key = ${key} AND invitees.email <> meetings.organiser_email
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
            organiser: String(row['organiser_email']),
          }),
        )
      }
      return { cancellations, status: 'cancelled' }
    }),
  )
}
