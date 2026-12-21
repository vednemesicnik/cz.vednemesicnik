/**
 * The association's mailboxes people write to and nobody signs in from, on its own domain.
 *
 * @param domain `AUTHORIZED_DOMAIN`, without the `@`.
 */

/** Where the confirmations are sent from, and where a donor writes about one. */
export function donationsMailbox(domain: string): string {
  return `dary@${domain}`
}

/** Where anybody asks what the association does with their data. */
export function personalDataMailbox(domain: string): string {
  return `udaje@${domain}`
}
