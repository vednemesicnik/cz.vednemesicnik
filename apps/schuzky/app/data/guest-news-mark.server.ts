import type { Database } from 'remix/data-table'

import { meetings } from './schema.generated.ts'

/**
 * The mark of a meeting whose guests may have something to be told (`guest-notices.server.ts`).
 * It is set inside the transaction that records the outcome, so the news is not lost when whoever
 * learnt it goes away before the e-mails are written.
 */

export async function markGuestNews(transaction: Database, key: string): Promise<void> {
  await transaction.updateMany(meetings, { has_guest_news: true }, { where: { key } })
}

export async function clearGuestNews(transaction: Database, key: string): Promise<void> {
  await transaction.updateMany(meetings, { has_guest_news: false }, { where: { key } })
}
