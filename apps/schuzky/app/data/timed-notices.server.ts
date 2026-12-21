import type { Database } from 'remix/data-table'
import { and, eq, or, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { cancelsOn, warnsOn } from '../domain/abandonment.ts'
import { canConfirm, type MeetingState } from '../domain/meeting-state.ts'
import { pragueDate, pragueInstant, stamp, startOfPragueDay } from '../domain/time.ts'
import { inviteesOf } from './invitees.server.ts'
import { isReadAs, stateIn, stateOf } from './meeting-moves.server.ts'
import {
  insertGuestLink,
  newToken,
  NOTICES_PER_DAY,
  type PendingEmail,
  REMINDER_INTERVAL,
  writeNotice,
} from './meetings.server.ts'
import { noticesSince, type NoticeStatus } from './notices.server.ts'
import { meetings, notices, type NoticesRow } from './schema.generated.ts'
import { readTimedMeeting } from './timed-meeting.server.ts'

/**
 * The e-mails the app sends by itself (`architecture.md` § Background jobs, _Připomínky_): which
 * meetings have one due and the notice of each. A meeting takes one transaction that reads
 * everything again, so nothing is written for a meeting that changed since the job looked.
 *
 * An e-mail nobody confirmed is written again on its own row: the id and the idempotency key
 * written with it stay, so the mail service can drop a repeat while it remembers the key.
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

type WrittenNotice = {
  createdAt: Temporal.Instant
  id: string
  mailKey: string
  status: NoticeStatus
}

function writtenNotice(row: NoticesRow): WrittenNotice {
  return {
    createdAt: Temporal.Instant.from(row.created_at),
    id: row.id,
    mailKey: row.mail_key,
    status: row.status,
  }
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

type Recipient = { email: string; inviteeId: string; isGuest: boolean }

/**
 * Opens a notice again for another attempt under the key it was written with, counted in the day
 * of `at`. A guest gets a new link, since the one the first attempt carried is kept only as its
 * hash.
 */
async function reopenNotice(
  transaction: Database,
  notice: WrittenNotice,
  recipient: Recipient,
  at: Temporal.Instant,
): Promise<PendingEmail> {
  let token = recipient.isGuest ? newToken() : null
  if (token !== null) await insertGuestLink(transaction, recipient.inviteeId, token, at)
  await transaction.update(notices, notice.id, { created_at: stamp(at), status: 'pending' })
  return { ...recipient, mailKey: notice.mailKey, noticeId: notice.id, token }
}

/** The meeting's newest notice of `kind` written on the Prague day `since` or later. */
async function latestNotice(
  database: Database,
  key: string,
  kind: OrganiserNotice['kind'],
  since: Temporal.PlainDate,
): Promise<WrittenNotice | null> {
  let from = pragueInstant(since.toPlainDateTime())
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let found = await database.exec(
    sql`SELECT * FROM notices
      WHERE meeting_key = ${key} AND kind = ${kind} AND created_at >= ${stamp(from)}
      ORDER BY created_at DESC, rowid DESC LIMIT 1`,
  )
  let [latest] = readTableRows(notices, found)
  return latest === undefined ? null : writtenNotice(latest)
}

/**
 * The reminder that counts for each invitee of meeting `key` among those written after `since`: one
 * that left before any other, then the newest.
 */
async function remindersSince(
  database: Database,
  key: string,
  since: Temporal.Instant,
): Promise<Map<string | null, WrittenNotice>> {
  /* In SQL, because the builder orders by no comparison and has no `rowid`. */
  let found = await database.exec(
    sql`SELECT * FROM notices
      WHERE meeting_key = ${key} AND kind = 'reminder' AND created_at > ${stamp(since)}
      ORDER BY status = 'sent' DESC, created_at DESC, rowid DESC`,
  )
  let counting = new Map<string | null, WrittenNotice>()
  for (let row of readTableRows(notices, found)) {
    if (!counting.has(row.invitee_id)) counting.set(row.invitee_id, writtenNotice(row))
  }
  return counting
}

export function createTimedNoticeStore(database: Database): TimedNoticeStore {
  return {
    async due(at) {
      let today = pragueDate(at)
      let tomorrow = today.add({ days: 1 }).toString()
      let found = await database.findMany(meetings, {
        orderBy: [
          ['deadline', 'asc'],
          ['key', 'asc'],
        ],
        where: or(
          isReadAs(['pick'], today),
          and(eq(meetings.state, 'voting'), eq(meetings.deadline, tomorrow)),
        ),
      })
      let keysIn = (state: MeetingState) =>
        found.filter((row) => stateOf(row, today) === state).map((row) => row.key)
      return { organisers: keysIn('pick'), voters: keysIn('voting') }
    },

    remindVoters({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<VotersReminded> => {
          let nobody: VotersReminded = { reminders: [], status: 'written', unsettled: 0 }
          let meeting = await readTimedMeeting(transaction, key)
          let isLastDayTomorrow =
            meeting?.deadline.equals(pragueDate(at).add({ days: 1 })) === true &&
            (await stateIn(transaction, key, at)) === 'voting'
          if (meeting === null || !isLastDayTomorrow) return nobody

          let reminded = await remindersSince(transaction, key, at.subtract(REMINDER_INTERVAL))
          let voters = (await inviteesOf(transaction, key))
            .filter((invitee) => invitee.votedAt === null && invitee.email !== meeting.organiser)
            .map((invitee) => ({
              last: reminded.get(invitee.id) ?? null,
              recipient: {
                email: invitee.email,
                inviteeId: invitee.id,
                isGuest: invitee.kind === 'guest',
              },
            }))
          let unsettled = voters.filter(({ last }) => isUnsettled(last, at)).length
          let recipients = voters.filter(({ last }) => last === null || isUnconfirmed(last, at))

          let today = startOfPragueDay(at)
          let sent = await noticesSince(transaction, meeting.organiser, today)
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
                ? await writeNotice(transaction, {
                    ...recipient,
                    at,
                    key,
                    kind: 'reminder',
                    organiser: meeting.organiser,
                  })
                : await reopenNotice(transaction, last, recipient, at),
            )
          }
          return { reminders, status: 'written', unsettled }
        }),
      )
    },

    tellOrganiser({ at, key }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<OrganiserNotice | 'unsettled' | null> => {
          let meeting = await readTimedMeeting(transaction, key)
          if (meeting === null || (await stateIn(transaction, key, at)) !== 'pick') return null

          let today = pragueDate(at)
          let { inviteeId, organiser } = meeting
          let recipient = { email: organiser, inviteeId, isGuest: false }
          let write = async (kind: OrganiserNotice['kind'], last: WrittenNotice | null) =>
            last !== null && isUnconfirmed(last, at)
              ? reopenNotice(transaction, last, recipient, at)
              : writeNotice(transaction, { ...recipient, at, key, kind, organiser })

          if (meeting.slots.some((slot) => canConfirm('pick', slot.startsAt, at))) {
            /* Only since voting ended last: an extended vote starts the reminders over. */
            let last = await latestNotice(
              transaction,
              key,
              'pick-date',
              meeting.deadline.add({ days: 1 }),
            )
            if (isUnsettled(last, at)) return 'unsettled'
            let isDue =
              last === null ||
              isUnconfirmed(last, at) ||
              (last.status === 'sent' &&
                pragueDate(last.createdAt).until(today).days >= PICK_DATE_EVERY_DAYS)
            return isDue ? { email: await write('pick-date', last), kind: 'pick-date' } : null
          }

          if (Temporal.PlainDate.compare(today, warnsOn(meeting)) < 0) return null
          let last = await latestNotice(transaction, key, 'cancellation-warning', warnsOn(meeting))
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
