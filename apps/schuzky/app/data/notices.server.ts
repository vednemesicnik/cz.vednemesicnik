import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'

/**
 * The record of every e-mail the app sends on an organiser's behalf: the daily cap of
 * `security.md` § The app as a mailer counts it, and a failed one stays visible here. A row is
 * written with what it is about, in the same transaction, and marked once the line answers.
 */

export type NoticeStatus = 'failed' | 'pending' | 'sent'

export type NoticeStore = {
  /** Records how the mail line answered an e-mail. */
  mark(id: number, status: Exclude<NoticeStatus, 'pending'>): Promise<void>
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

export function createNoticeStore(database: Database): NoticeStore {
  return {
    async mark(id, status) {
      await oneAtATime(database, () =>
        database.exec(sql`UPDATE notices SET status = ${status} WHERE id = ${id}`),
      )
    },
  }
}
