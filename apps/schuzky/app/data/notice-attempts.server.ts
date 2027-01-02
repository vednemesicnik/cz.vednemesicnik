import type { Database } from 'remix/data-table'

import { stamp } from '../domain/time.ts'
import { insertGuestLink, newToken, type PendingEmail } from './meetings.server.ts'
import type { NoticeStatus } from './notices.server.ts'
import { notices, type NoticesRow } from './schema.generated.ts'

/**
 * A second attempt at an e-mail nobody confirmed, on its own row: the id and the idempotency key
 * written with it stay, so the mail service can drop a repeat while it remembers the key.
 */

/** How long an e-mail without an answer may still be on its way, so no run sends it again. */
export const NOTICE_SETTLES_AFTER = Temporal.Duration.from({ minutes: 15 })

export type WrittenNotice = {
  createdAt: Temporal.Instant
  id: string
  mailKey: string
  status: NoticeStatus
}

export function writtenNotice(row: NoticesRow): WrittenNotice {
  return {
    createdAt: Temporal.Instant.from(row.created_at),
    id: row.id,
    mailKey: row.mail_key,
    status: row.status,
  }
}

/** Whether the e-mail was refused, or never answered. */
export function isUnconfirmed(notice: WrittenNotice, at: Temporal.Instant): boolean {
  if (notice.status === 'sent') return false
  return (
    notice.status === 'failed' ||
    Temporal.Instant.compare(notice.createdAt.add(NOTICE_SETTLES_AFTER), at) <= 0
  )
}

/** Whether the e-mail may still be on its way. */
export function isUnsettled(notice: WrittenNotice | null, at: Temporal.Instant): boolean {
  return notice?.status === 'pending' && !isUnconfirmed(notice, at)
}

export type Recipient = { email: string; inviteeId: string; isGuest: boolean }

/**
 * Opens a notice again for another attempt under the key it was written with, counted in the day
 * of `at`. A guest gets a new link, since the one the first attempt carried is kept only as its
 * hash.
 */
export async function reopenNotice(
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
