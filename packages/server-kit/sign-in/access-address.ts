import type { AccessKind } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type { AccessKind }

/**
 * The address typed into a Settings' access list, and the words every app's list gives it
 * (Publikace `14b`, Schůzky `16a`). Pure, so the messages are tested here rather than through a
 * page.
 */

/** Addresses are compared lower-cased and trimmed; Google treats them that way too. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** The longest address a mail server accepts in a path (RFC 5321). */
const MAX_EMAIL_LENGTH = 254

/**
 * Whether the text has the shape of an address: one `@`, something before it, a dot after it, no
 * whitespace and at most 254 characters. Deliberately loose, because Google decides what exists;
 * this only stops a typo that could never be one. The length is checked first, so that the pattern
 * only ever reads a short text.
 */
export function isEmailShaped(value: string): boolean {
  return value.length <= MAX_EMAIL_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/** Whether a normalised address is on the domain, `domain` given without the `@`. */
export function isOnDomain(email: string, domain: string): boolean {
  return domain !== '' && email.endsWith(`@${domain}`)
}

export type AddressCheck = { email: string; ok: true } | { message: string; ok: false }

/**
 * An address off the domain, for an account and a group alike. The hint under the field names
 * the domain and its label the kind, so it repeats neither (`xlzjoy97`, worded by the
 * copywriter).
 */
export const OFF_DOMAIN_MESSAGE = tied`Použijte adresu na doméně spolku.`

export const INVALID_ADDRESS_MESSAGE = 'Zadejte platnou e-mailovou adresu.'

/** Checks what was typed into the add form, before anything is asked of the database. */
export function checkAddress(value: string, domain: string): AddressCheck {
  let email = normalizeEmail(value)
  if (!isEmailShaped(email)) return { message: INVALID_ADDRESS_MESSAGE, ok: false }
  if (!isOnDomain(email, domain)) return { message: OFF_DOMAIN_MESSAGE, ok: false }
  return { email, ok: true }
}

/** _Už je v seznamu_. Only the list is checked, so it says _přidaný_, not _má přístup_. */
export function duplicateMessage(kind: AccessKind, email: string): string {
  return kind === 'account' ? `Účet ${email} už je přidaný.` : `Skupina ${email} už je přidaná.`
}

/** The membership service does not know the group (`unknown_group`). */
export function unknownGroupMessage(email: string): string {
  return tied`Požádejte člověka, který spravuje Google Workspace, o povolení skupiny ${email} pro ověřování členství.`
}

/** The membership service did not answer while a group was being added. */
export const MEMBERSHIP_UNAVAILABLE_MESSAGE =
  'Zkuste skupinu přidat za chvíli znovu. Členství teď nelze ověřit.'

/**
 * The toast after adding a group, with its name when the service gave one. It says the group was
 * added rather than that its members may do something: a Google group can have members outside
 * the domain, who never sign in (`ooltisq0`, worded by the copywriter).
 */
export function addedGroupMessage(email: string, groupName: string | null): string {
  return groupName === null ? `Přidána skupina ${email}.` : `Přidána skupina „${groupName}“.`
}
