import { isOnDomainOf } from './public/invitees.ts'

/* The mailboxes the apps send from, beside their working accounts (`*.app@`). */
const SENDING_MAILBOXES = new Set(['oznameni', 'publikace', 'schuzky', 'zadosti'])

/**
 * Whether an address belongs to one of the magazine's apps. Nobody reads its mail, so it is never
 * offered as an invitee nor counted among a group's members (`16a`). The same name outside the
 * domain is somebody else's.
 *
 * @param domain Without the `@`.
 */
export function isAppAccount(email: string, domain: string): boolean {
  if (!isOnDomainOf(email, domain)) return false
  let local = email.slice(0, email.indexOf('@')).toLowerCase()
  return local.endsWith('.app') || SENDING_MAILBOXES.has(local)
}

/**
 * The address Schůzky writes to people from, lower-cased. Its e-mails leave from it, and so do
 * Google's about a meeting in its own calendar.
 *
 * @param domain Without the `@`.
 */
export function mailboxAddress(domain: string): string {
  return `schuzky@${domain}`
}
