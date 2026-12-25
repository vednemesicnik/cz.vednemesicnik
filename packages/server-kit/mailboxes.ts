/**
 * The association's mailboxes the apps send people to, on its own domain. Nobody signs in from
 * them, and people read them, not an app.
 *
 * @param domain `AUTHORIZED_DOMAIN`, without the `@`.
 */

/**
 * The newsroom's public address, where somebody outside the domain writes back, so that no group
 * inside it need take mail from outside.
 */
export function newsroomMailbox(domain: string): string {
  return `redakce@${domain}`
}

/** Where anybody asks what the association does with their data. */
export function personalDataMailbox(domain: string): string {
  return `udaje@${domain}`
}

/** Where people write to the association's leadership about membership. */
export function membershipMailbox(domain: string): string {
  return `clenstvi@${domain}`
}
