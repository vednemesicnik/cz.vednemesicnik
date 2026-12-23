/**
 * Žádosti's own mailbox on the association's domain, where the confirmations are sent from and
 * where a donor writes about one. The others are in `@vednemesicnik/server-kit/mailboxes.ts`.
 *
 * @param domain `AUTHORIZED_DOMAIN`, without the `@`.
 */
export function donationsMailbox(domain: string): string {
  return `dary@${domain}`
}
