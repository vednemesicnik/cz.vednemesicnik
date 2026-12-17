import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { stamp } from '../domain/time.ts'
import { noticeKey } from '../mail/notice-key.ts'
import type { Notice } from '../mail/send-notice.server.ts'

/**
 * The record of every e-mail the app sends on an organiser's behalf: the daily cap of
 * `security.md` § The app as a mailer counts it, and a failed one stays visible here. A row is
 * written with what it is about, in the same transaction, and marked once the line answers.
 */

export type NoticeStatus = 'failed' | 'pending' | 'sent'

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
export async function noticesSince(
  database: Database,
  organiser: string,
  since: Temporal.Instant,
): Promise<number> {
  let result = await database.exec(
    sql`SELECT COUNT(*) AS n FROM notices
      WHERE organiser_email = ${organiser} AND created_at >= ${stamp(since)}
        AND kind <> 'vote-confirmation'`,
  )
  return Number(result.rows?.[0]?.['n'] ?? 0)
}

/** A meeting's vote confirmations written since `since`, read inside the caller's transaction. */
export async function confirmationsSince(
  database: Database,
  meetingKey: string,
  since: Temporal.Instant,
): Promise<number> {
  let result = await database.exec(
    sql`SELECT COUNT(*) AS n FROM notices
      WHERE meeting_key = ${meetingKey} AND kind = 'vote-confirmation'
        AND created_at >= ${stamp(since)}`,
  )
  return Number(result.rows?.[0]?.['n'] ?? 0)
}

/**
 * Writes the notice of one e-mail as `pending`, inside the caller's transaction, with its
 * idempotency key made once here and kept in `mail_key`.
 *
 * @param notice.inviteeId `null` only for a vote's confirmation, which goes to no invitee.
 */
export async function insertNotice(
  database: Database,
  notice: {
    at: Temporal.Instant
    inviteeId: string | null
    kind: Notice['kind']
    meetingKey: string
    organiser: string
  },
): Promise<InsertedNotice> {
  let noticeId = newRowId()
  let mailKey = noticeKey(notice.meetingKey, notice.kind, noticeId)
  await database.exec(
    sql`INSERT INTO notices (id, meeting_key, invitee_id, organiser_email, kind, status, created_at,
        mail_key)
      VALUES (${noticeId}, ${notice.meetingKey}, ${notice.inviteeId}, ${notice.organiser},
        ${notice.kind}, 'pending', ${stamp(notice.at)}, ${mailKey})`,
  )
  return { mailKey, noticeId }
}

export function createNoticeStore(database: Database): NoticeStore {
  return {
    async failedAddresses(key, ids) {
      let found = await database.exec(
        sql`SELECT notices.id, invitees.email
          FROM notices JOIN invitees ON invitees.id = notices.invitee_id
          WHERE notices.meeting_key = ${key} AND notices.status = 'failed'
          ORDER BY invitees.rowid`,
      )
      return (found.rows ?? [])
        .filter((row) => ids.includes(String(row['id'])))
        .map((row) => String(row['email']))
    },

    async mark(id, status) {
      await oneAtATime(database, () =>
        database.exec(sql`UPDATE notices SET status = ${status} WHERE id = ${id}`),
      )
    },
  }
}
