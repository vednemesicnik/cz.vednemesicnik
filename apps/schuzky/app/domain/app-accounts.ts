/* The mailboxes the apps send from, beside their working accounts (`*.app@`). */
const SENDING_MAILBOXES = new Set(['oznameni', 'publikace', 'schuzky', 'ucty'])

/**
 * Whether an address on the domain belongs to one of the magazine's apps. Nobody reads its mail, so
 * it is never offered as an invitee nor counted among a group's members (`16a`).
 */
export function isAppAccount(email: string): boolean {
  let local = email.slice(0, email.indexOf('@')).toLowerCase()
  return local.endsWith('.app') || SENDING_MAILBOXES.has(local)
}
