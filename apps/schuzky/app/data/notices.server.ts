import type { Database } from 'remix/data-table'
import { and, eq, gte, ne, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { noticeKey } from '../mail/notice-key.ts'
import type { Notice } from '../mail/send-notice.server.ts'
import { notices } from './schema.generated.ts'
import { wallClock } from './slots.server.ts'

/**
 * The record of every e-mail the app sends on an organiser's behalf: the daily cap of
 * `security.md` § The app as a mailer counts it, and a failed one stays visible here. A row is
 * written with what it is about, in the same transaction, and marked once the line answers.
 */

export type NoticeStatus = 'failed' | 'pending' | 'sent'

/**
 * What an e-mail about a confirmed meeting says of it, for the next one to the same guest to be
 * counted from. `place` is `null` where the e-mail names a date that holds no more.
 */
export type ToldArrangement = {
  endsAt: Temporal.PlainDateTime
  place: string | null
  startsAt: Temporal.PlainDateTime
}

/** A notice as it was written: its row, and the key every attempt at its e-mail is sent under. */
export type InsertedNotice = { mailKey: string; noticeId: string }

export type NoticeStore = {
  /** Who the e-mails `ids` of meeting `key` were for, those of them that did not leave. */
  failedAddresses(key: string, ids: readonly string[]): Promise<string[]>
  /** Records how the mail line answered an e-mail. */
  mark(id: string, status: Exclude<NoticeStatus, 'pending'>): Promise<void>
}

/**
 * E-mails written for `organiser` since `since`, read inside the caller's transaction. A vote's
 * confirmation is left out: the open link's form has a budget of its own and never spends the
 * organiser's (`security.md` § The app as a mailer).
 */
export function noticesSince(
  database: Database,
  organiser: string,
  since: Temporal.Instant,
): Promise<number> {
  return database.count(notices, {
    where: and(
      eq(notices.organiser_email, organiser),
      gte(notices.created_at, stamp(since)),
      ne(notices.kind, 'vote-confirmation'),
    ),
  })
}

/** A meeting's vote confirmations written since `since`, read inside the caller's transaction. */
export function confirmationsSince(
  database: Database,
  meetingKey: string,
  since: Temporal.Instant,
): Promise<number> {
  return database.count(notices, {
    where: and(
      eq(notices.meeting_key, meetingKey),
      eq(notices.kind, 'vote-confirmation'),
      gte(notices.created_at, stamp(since)),
    ),
  })
}

/**
 * Writes the notice of one e-mail as `pending`, inside the caller's transaction, with its
 * idempotency key made once here and kept in `mail_key`.
 *
 * @param notice.inviteeId `null` only for a vote's confirmation, which goes to no invitee.
 * @param notice.told Left out for an e-mail that `guest-notices.server.ts` does not write.
 */
export async function insertNotice(
  database: Database,
  notice: {
    at: Temporal.Instant
    inviteeId: string | null
    kind: Notice['kind']
    meetingKey: string
    organiser: string
    told?: ToldArrangement
  },
): Promise<InsertedNotice> {
  let noticeId = newRowId()
  let mailKey = noticeKey(notice.meetingKey, notice.kind, noticeId)
  await database.create(notices, {
    created_at: stamp(notice.at),
    id: noticeId,
    invitee_id: notice.inviteeId,
    kind: notice.kind,
    mail_key: mailKey,
    meeting_key: notice.meetingKey,
    organiser_email: notice.organiser,
    status: 'pending',
    ...(notice.told === undefined
      ? {}
      : {
          told_ends_at: wallClock(notice.told.endsAt),
          told_place: notice.told.place,
          told_starts_at: wallClock(notice.told.startsAt),
        }),
  })
  return { mailKey, noticeId }
}

export function createNoticeStore(database: Database): NoticeStore {
  return {
    async failedAddresses(key, ids) {
      /* In SQL, because the builder has no `rowid`, the only order of the invitations. */
      let found = await database.exec(
        sql`SELECT notices.id, invitees.email
          FROM notices JOIN invitees ON invitees.id = notices.invitee_id
          WHERE notices.meeting_key = ${key} AND notices.status = 'failed'
          ORDER BY invitees.rowid`,
      )
      return (found.rows ?? [])
        .map((row) => readRow('notices', row))
        .filter((notice) => ids.includes(notice.text('id')))
        .map((notice) => notice.text('email'))
    },

    async mark(id, status) {
      await oneAtATime(database, () => database.updateMany(notices, { status }, { where: { id } }))
    },
  }
}
