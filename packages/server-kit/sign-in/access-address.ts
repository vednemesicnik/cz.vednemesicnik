import type { AccessKind } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipAnswer } from './group-membership.server.ts'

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

/** The hint under the field that adds an administrator, `domain` given without the `@`. */
export function administratorHint(domain: string): string {
  return tied`Jen adresa @${domain}. Přidaný účet bude správcem.`
}

/** The toast after adding an administrator, in every app whose Settings lists them. */
export function administratorAddedMessage(email: string): string {
  return `${email} je správcem.`
}

/**
 * What to do about an address that is no group of the domain (`unknown_group`): the error at the
 * field that adds one, and the first sentences under one that is listed, where the app adds what it
 * means there (`abmj8qaj`, worded by the copywriter). It names no cause, since the service does not
 * tell a mistyped address from a deleted group or an account's address.
 *
 * @param options.mayBeAccount The address may be one account's, which the service answers the same
 *   way and for which there is nothing to do.
 */
export function unknownGroupMessage(
  email: string,
  options: { mayBeAccount?: boolean } = {},
): string {
  return options.mayBeAccount === true
    ? tied`Pokud má být ${email} adresou skupiny, zkontrolujte ji. Na této adrese žádná skupina není.`
    : tied`Zkontrolujte adresu. Na adrese ${email} není žádná skupina.`
}

/**
 * How soon a changed group shows, which is as long as an answer about it is kept (`SETTLED_TTL`).
 * An app that says it in a sentence of its own writes the time the same way.
 */
export const GROUP_CHANGE_SHOWS = 'Změna se projeví do 10 minut.'

/** The membership service did not answer while a group was being added. */
export const MEMBERSHIP_UNAVAILABLE_MESSAGE =
  'Zkuste skupinu přidat za chvíli znovu. Členství teď nelze ověřit.'

/**
 * Why a group cannot be saved, from what the membership service answers about it; `undefined` for
 * one it knows. Settings ask on every save, also when the group stays, so a group that is not on the
 * domain shows at the field and not as something nobody can open. Whether the account asked about is
 * a member does not matter.
 */
export function groupRefusal(answer: MembershipAnswer, email: string): string | undefined {
  if (answer.status === 'unknown-group') return unknownGroupMessage(email)
  if (answer.status === 'unavailable') return MEMBERSHIP_UNAVAILABLE_MESSAGE
  return undefined
}

/**
 * The toast after adding a group, with its name when the service gave one. It says the group was
 * added rather than that its members may do something: a Google group can have members outside
 * the domain, who never sign in (`ooltisq0`, worded by the copywriter).
 */
export function addedGroupMessage(email: string, groupName: string | null): string {
  return groupName === null ? `Přidána skupina ${email}.` : `Přidána skupina „${groupName}“.`
}
