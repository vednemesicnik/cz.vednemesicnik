import type { Database } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { type AttemptSent, dropAttempt, hasLiveEvent } from './calendar-events.server.ts'
import { inviteesOf } from './invitees.server.ts'
import { move, stateIn } from './meeting-moves.server.ts'
import type { PendingEmail, WriteNotice } from './meetings.server.ts'
import { calendarEvents, meetings } from './schema.generated.ts'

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
    database.transaction(async (transaction): Promise<CancelResult> => {
      /* Asked before the move, which would take a confirmed meeting too and leave its event in
         the calendar. */
      let state = await stateIn(transaction, key, at)
      if (state !== 'voting' && state !== 'pick') return { status: 'not-open' }
      if (await hasLiveEvent(transaction, key, dropping)) return { status: 'confirming' }

      if (dropping !== null) await dropAttempt(transaction, key, dropping)
      await move(transaction, key, 'cancelled', at, { cancelled_at: stamp(at) })
      return {
        cancellations: await writeCancellations(transaction, key, at, writeNotice),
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
    database.transaction(async (transaction): Promise<FinishResult> => {
      let row = await transaction.findOne(calendarEvents, {
        where: { event_id: eventId, meeting_key: key, status: 'created' },
      })
      if (row === null) return { status: 'not-open' }
      let isLastSent = row.delete_sent_at === stamp(sentAt)
      let state = await stateIn(transaction, key, at)
      if (state === 'confirmed' && row.deleted_at === null) {
        if (known === 'read' && !(isLastSent && row.delete_failed_at === null)) {
          return { status: 'not-open' }
        }
        await transaction.update(calendarEvents, row.id, { deleted_at: stamp(at) })
        await move(transaction, key, 'cancelled', at, { cancelled_at: stamp(sentAt) })
      } else if (state !== 'cancelled' || known === 'read') {
        return { status: 'not-open' }
      }

      if (known !== 'gone' || !isLastSent) {
        return { cancellations: [], status: 'cancelled', toldBy: 'calendar' }
      }
      let cancellations = await writeCancellations(transaction, key, at, writeNotice)
      return { cancellations, status: 'cancelled', toldBy: 'app' }
    }),
  )
}

/** Writes one cancellation e-mail for everybody invited but the organiser, inside the caller's transaction. */
async function writeCancellations(
  transaction: Database,
  key: string,
  at: Temporal.Instant,
  writeNotice: WriteNotice,
): Promise<PendingEmail[]> {
  let organiser = (await transaction.find(meetings, { key }))?.organiser_email
  if (organiser === undefined) return []
  let cancellations: PendingEmail[] = []
  for (let invitee of await inviteesOf(transaction, key)) {
    if (invitee.email === organiser) continue
    cancellations.push(
      await writeNotice(transaction, {
        at,
        email: invitee.email,
        inviteeId: invitee.id,
        isGuest: invitee.kind === 'guest',
        key,
        kind: 'cancellation',
        organiser,
      }),
    )
  }
  return cancellations
}
