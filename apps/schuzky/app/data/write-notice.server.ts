import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { stamp } from '../domain/time.ts'
import { hashToken, newToken } from './guest-token.server.ts'

/** One e-mail to send after the transaction that wrote its notice. */
export type PendingEmail = {
  email: string
  inviteeId: number
  isGuest: boolean
  noticeId: number
  /**
   * A guest's new personal link token, which exists only here and in their e-mail; the links they
   * have keep holding.
   */
  token: string | null
}

/**
 * Writes the notice of one e-mail, with a new personal link for a guest, inside the caller's
 * transaction, which has counted it in the daily cap where the cap holds it back.
 */
export async function writeNotice(
  db: Database,
  notice: {
    at: Temporal.Instant
    email: string
    inviteeId: number
    isGuest: boolean
    key: string
    kind: 'cancellation' | 'dates-changed' | 'invitation' | 'reminder'
    organiser: string
  },
): Promise<PendingEmail> {
  let { email, inviteeId, isGuest } = notice
  let at = stamp(notice.at)
  let token: string | null = null
  if (isGuest) {
    token = newToken()
    await db.exec(
      sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
        VALUES (${inviteeId}, ${hashToken(token)}, ${at})`,
    )
  }
  let inserted = await db.exec(
    sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status, created_at)
      VALUES (${notice.key}, ${inviteeId}, ${notice.organiser}, ${notice.kind}, 'pending', ${at})
      RETURNING id`,
  )
  return { email, inviteeId, isGuest, noticeId: Number(inserted.rows?.[0]?.['id']), token }
}
