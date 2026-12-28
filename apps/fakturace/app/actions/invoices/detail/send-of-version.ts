import type { Invoice } from '../../../domain/invoice.ts'

/**
 * When the version went out, or null when it never did.
 *
 * Off the history rather than off a column of its own: `applySend` already writes the version
 * onto the `sent` event, so a second place to keep it would be a second place to get it wrong.
 * The newest such event wins, because a version can be sent again.
 */
export function sendOfVersion(
  invoice: Invoice,
  versionNumber: number,
): Temporal.PlainDateTime | null {
  let sent: Temporal.PlainDateTime | null = null
  for (let event of invoice.history) {
    if (event.kind !== 'sent' || event.versionNumber !== versionNumber) continue
    if (sent === null || Temporal.PlainDateTime.compare(event.at, sent) > 0) sent = event.at
  }
  return sent
}
