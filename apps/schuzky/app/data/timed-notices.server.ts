import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { cancelsOn, warnsOn } from '../domain/abandonment.ts'
import { canConfirm } from '../domain/meeting-state.ts'
import { parseStamp, pragueDate, pragueInstant, stamp, startOfPragueDay } from '../domain/time.ts'
import { effectiveState, stateIn } from './meeting-moves.server.ts'
import {
  hashToken,
  newToken,
  NOTICES_PER_DAY,
  type PendingEmail,
  REMINDER_INTERVAL,
  writeNotice,
} from './meetings.server.ts'
import { noticesSince, type NoticeStatus } from './notices.server.ts'

/**
 * The e-mails the app sends by itself (`architecture.md` § Background jobs, _Připomínky_): which
 * meetings have one due and the notice of each. A meeting takes one transaction that reads
 * everything again, so nothing is written for a meeting that changed since the job looked.
 *
 * An e-mail nobody confirmed is written again on its own row: the id, and the idempotency key
 * made of it, stay, so the mail service can drop a repeat while it remembers the key.
 */

/** How long an e-mail without an answer may still be on its way, so no run sends it again. */
export const NOTICE_SETTLES_AFTER = Temporal.Duration.from({ minutes: 15 })

/** The organiser is asked again to choose a date after this many days. */
const PICK_DATE_EVERY_DAYS = 2

export type VotersReminded =
  /**
   * `reminders` is empty when nobody is left to remind. `unsettled` counts the voters left out
   * because an earlier reminder may still be on its way to them.
   */
  | { reminders: PendingEmail[]; status: 'written'; unsettled: number }
  /** Reminding all `recipients` would send more e-mails today than the cap's `remaining`. */
  | { recipients: number; remaining: number; status: 'notice-cap' }

/** The e-mail an organiser gets this time. */
export type OrganiserNotice =
  | { email: PendingEmail; kind: 'pick-date' }
  | { cancelsOn: Temporal.PlainDate; email: PendingEmail; kind: 'cancellation-warning' }

export type TimedNoticeStore = {
  /** The meetings whose voting ends on the Prague day after `at`, and those without a date. */
  due(at: Temporal.Instant): Promise<{ organisers: string[]; voters: string[] }>
  /**
   * Writes what the organiser of a meeting whose voting ended is to be told at `at`: to choose a
   * date while one is still to come, or that the app cancels the meeting the next night. `null`
   * when it is nothing today, `'unsettled'` when an earlier e-mail may still be on its way. The
   * daily cap counts it and never holds it back.
   */
  tellOrganiser(query: {
    at: Temporal.Instant
    key: string
  }): Promise<OrganiserNotice | 'unsettled' | null>
  /**
   * Writes a reminder for each invitee without a vote but the organiser, the day before voting
   * ends. Somebody reminded in the last 24 hours, by hand or by the job, is left out.
   */
  remindVoters(query: { at: Temporal.Instant; key: string }): Promise<VotersReminded>
}

type WrittenNotice = { createdAt: Temporal.Instant; id: number; status: NoticeStatus }

/** The notice in the columns `id`, `status` and `created_at`; `null` for a row without one. */
function writtenNotice(row: Record<string, unknown> | undefined): WrittenNotice | null {
  let createdAt = parseStamp(row?.['created_at'])
  if (row === undefined || createdAt === null) return null
  return { createdAt, id: Number(row['id']), status: row['status'] as NoticeStatus }
}

/** Whether the e-mail is to be sent again: refused, or never answered. */
function isUnconfirmed(notice: WrittenNotice, at: Temporal.Instant): boolean {
  if (notice.status === 'sent') return false
  return (
    notice.status === 'failed' ||
    Temporal.Instant.compare(notice.createdAt.add(NOTICE_SETTLES_AFTER), at) <= 0
  )
}

/** Whether the e-mail may still be on its way. */
function isUnsettled(notice: WrittenNotice | null, at: Temporal.Instant): boolean {
  return notice?.status === 'pending' && !isUnconfirmed(notice, at)
}

type Recipient = { email: string; inviteeId: number; isGuest: boolean }

/**
 * Opens a notice again for another attempt, counted in the day of `at`. A guest gets a new link,
 * since the one the first attempt carried is kept only as its hash.
 */
async function reopenNotice(
  db: Database,
  noticeId: number,
  recipient: Recipient,
  at: Temporal.Instant,
): Promise<PendingEmail> {
  let token: string | null = null
  if (recipient.isGuest) {
    token = newToken()
    await db.exec(
      sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
        VALUES (${recipient.inviteeId}, ${hashToken(token)}, ${stamp(at)})`,
    )
  }
  await db.exec(
    sql`UPDATE notices SET status = 'pending', created_at = ${stamp(at)} WHERE id = ${noticeId}`,
  )
  return { ...recipient, noticeId, token }
}

type TimedMeeting = {
  deadline: Temporal.PlainDate
  durationMinutes: number
  /** The organiser's own row among the invitees. */
  inviteeId: number
  organiser: string
  slots: { id: number; startsAt: Temporal.PlainDateTime }[]
}

async function readMeeting(db: Database, key: string): Promise<TimedMeeting | null> {
  let found = await db.exec(
    sql`SELECT meetings.deadline, meetings.duration_minutes, meetings.organiser_email,
        invitees.id AS invitee_id
      FROM meetings JOIN invitees
        ON invitees.meeting_key = meetings.key AND invitees.email = meetings.organiser_email
      WHERE meetings.key = ${key}`,
  )
  let row = found.rows?.[0]
  if (row === undefined) return null
  let slots = await db.exec(
    sql`SELECT id, starts_at FROM slots WHERE meeting_key = ${key} ORDER BY starts_at, id`,
  )
  return {
    deadline: Temporal.PlainDate.from(String(row['deadline'])),
    durationMinutes: Number(row['duration_minutes']),
    inviteeId: Number(row['invitee_id']),
    organiser: String(row['organiser_email']),
    slots: (slots.rows ?? []).map((slot) => ({
      id: Number(slot['id']),
      startsAt: Temporal.PlainDateTime.from(String(slot['starts_at'])),
    })),
  }
}

/** The meeting's newest notice of `kind` written on the Prague day `since` or later. */
async function latestNotice(
  db: Database,
  key: string,
  kind: OrganiserNotice['kind'],
  since: Temporal.PlainDate,
): Promise<WrittenNotice | null> {
  let from = pragueInstant(since.toPlainDateTime())
  let found = await db.exec(
    sql`SELECT id, status, created_at FROM notices
      WHERE meeting_key = ${key} AND kind = ${kind} AND created_at >= ${stamp(from)}
      ORDER BY created_at DESC, id DESC LIMIT 1`,
  )
  return writtenNotice(found.rows?.[0])
}

export function createTimedNoticeStore(database: Database): TimedNoticeStore {
  return {
    async due(at) {
      let today = pragueDate(at)
      let found = await database.exec(
        sql`SELECT key, state FROM (
            SELECT key, deadline, ${effectiveState(today)} AS state FROM meetings
          )
          WHERE state = 'pick'
            OR (state = 'voting' AND deadline = ${today.add({ days: 1 }).toString()})
          ORDER BY deadline, key`,
      )
      let keysIn = (state: string) =>
        (found.rows ?? []).filter((row) => row['state'] === state).map((row) => String(row['key']))
      return { organisers: keysIn('pick'), voters: keysIn('voting') }
    },

    remindVoters({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<VotersReminded> => {
          let nobody: VotersReminded = { reminders: [], status: 'written', unsettled: 0 }
          let meeting = await readMeeting(db, key)
          let isLastDayTomorrow =
            meeting?.deadline.equals(pragueDate(at).add({ days: 1 })) === true &&
            (await stateIn(db, key, at)) === 'voting'
          if (meeting === null || !isLastDayTomorrow) return nobody

          let found = await db.exec(
            sql`SELECT invitees.id AS invitee_id, invitees.email, people.kind,
                notices.id, notices.status, notices.created_at
              FROM invitees
              JOIN people ON people.email = invitees.email
              LEFT JOIN notices ON notices.id = (
                SELECT latest.id FROM notices AS latest
                WHERE latest.meeting_key = ${key} AND latest.invitee_id = invitees.id
                  AND latest.kind = 'reminder'
                  AND latest.created_at > ${stamp(at.subtract(REMINDER_INTERVAL))}
                ORDER BY latest.status = 'sent' DESC, latest.created_at DESC, latest.id DESC
                LIMIT 1
              )
              WHERE invitees.meeting_key = ${key} AND invitees.voted_at IS NULL
                AND invitees.email <> ${meeting.organiser}
              ORDER BY invitees.id`,
          )
          let voters = (found.rows ?? []).map((row) => ({
            last: writtenNotice(row),
            recipient: {
              email: String(row['email']),
              inviteeId: Number(row['invitee_id']),
              isGuest: row['kind'] === 'guest',
            },
          }))
          let unsettled = voters.filter(({ last }) => isUnsettled(last, at)).length
          let recipients = voters.filter(({ last }) => last === null || isUnconfirmed(last, at))

          let today = startOfPragueDay(at)
          let sent = await noticesSince(db, meeting.organiser, today)
          /* A row written today is in `sent` already, and opening it again adds none. */
          let added = recipients.filter(
            ({ last }) => last === null || Temporal.Instant.compare(last.createdAt, today) < 0,
          ).length
          if (added > 0 && sent + added > NOTICES_PER_DAY) {
            return {
              recipients: added,
              remaining: Math.max(0, NOTICES_PER_DAY - sent),
              status: 'notice-cap',
            }
          }

          let reminders: PendingEmail[] = []
          for (let { last, recipient } of recipients) {
            reminders.push(
              last === null
                ? await writeNotice(db, {
                    ...recipient,
                    at,
                    key,
                    kind: 'reminder',
                    organiser: meeting.organiser,
                  })
                : await reopenNotice(db, last.id, recipient, at),
            )
          }
          return { reminders, status: 'written', unsettled }
        }),
      )
    },

    tellOrganiser({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<OrganiserNotice | 'unsettled' | null> => {
          let meeting = await readMeeting(db, key)
          if (meeting === null || (await stateIn(db, key, at)) !== 'pick') return null

          let today = pragueDate(at)
          let { inviteeId, organiser } = meeting
          let recipient = { email: organiser, inviteeId, isGuest: false }
          let write = async (kind: OrganiserNotice['kind'], last: WrittenNotice | null) =>
            last !== null && isUnconfirmed(last, at)
              ? reopenNotice(db, last.id, recipient, at)
              : writeNotice(db, { ...recipient, at, key, kind, organiser })

          if (meeting.slots.some((slot) => canConfirm('pick', slot.startsAt, at))) {
            /* Only since voting ended last: an extended vote starts the reminders over. */
            let last = await latestNotice(db, key, 'pick-date', meeting.deadline.add({ days: 1 }))
            if (isUnsettled(last, at)) return 'unsettled'
            let isDue =
              last === null ||
              isUnconfirmed(last, at) ||
              (last.status === 'sent' &&
                pragueDate(last.createdAt).until(today).days >= PICK_DATE_EVERY_DAYS)
            return isDue ? { email: await write('pick-date', last), kind: 'pick-date' } : null
          }

          if (Temporal.PlainDate.compare(today, warnsOn(meeting)) < 0) return null
          let last = await latestNotice(db, key, 'cancellation-warning', warnsOn(meeting))
          if (isUnsettled(last, at)) return 'unsettled'
          if (last !== null && !isUnconfirmed(last, at)) return null
          return {
            cancelsOn: later(cancelsOn(meeting), today.add({ days: 1 })),
            email: await write('cancellation-warning', last),
            kind: 'cancellation-warning',
          }
        }),
      )
    },
  }
}

function later(one: Temporal.PlainDate, other: Temporal.PlainDate): Temporal.PlainDate {
  return Temporal.PlainDate.compare(one, other) >= 0 ? one : other
}
