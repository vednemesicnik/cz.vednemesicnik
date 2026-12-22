/**
 * The association's mailboxes people write to and nobody signs in from, on its own domain.
 *
 * @param domain `AUTHORIZED_DOMAIN`, without the `@`.
 */

/** Where the confirmations are sent from, and where a donor writes about one. */
export function donationsMailbox(domain: string): string {
  return `dary@${domain}`
}

/**
 * The newsroom's public address, where whoever was accepted or refused writes back, so that the
 * deciding group need not take mail from outside the domain.
 */
export function newsroomMailbox(domain: string): string {
  return `redakce@${domain}`
}

/** Where anybody asks what the association does with their data. */
export function personalDataMailbox(domain: string): string {
  return `udaje@${domain}`
}
