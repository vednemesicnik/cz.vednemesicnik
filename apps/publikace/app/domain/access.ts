/**
 * The words `14b` gives the access list beyond the ones every app's list shares
 * (`@vednemesicnik/server-kit/sign-in/access-address.ts`), and the proofreaders' address.
 *
 * Pure, so the field messages are tested here rather than through a page.
 */

import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  addedGroupMessage,
  type AccessKind,
  type AddressCheck,
  INVALID_ADDRESS_MESSAGE,
  isOnDomain,
  normalizeEmail,
  OFF_DOMAIN_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'

export {
  type AccessKind,
  type AddressCheck,
  checkAddress,
  duplicateMessage,
  isOnDomain,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  normalizeEmail,
  OFF_DOMAIN_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'

/**
 * `14b`, the toast after adding, with the group's name when the service gave one.
 *
 * A group's toast says it was added rather than that its members have access: a Google group can
 * have members outside the domain, who never sign in (`ooltisq0`, worded by the copywriter). An
 * account can only be added on the domain, so its toast can say it has access.
 */
export function addedMessage(kind: AccessKind, email: string, groupName: string | null): string {
  if (kind === 'account') return `${email} má přístup.`
  return addedGroupMessage(email, groupName)
}

/**
 * `14b`, the sentence over the read-only lists and the Callout that points at it.
 *
 * Both take their form from the same count, so they never disagree: _správce_ and _uvedeného_
 * for one administrator, _správci_ and _uvedené_ for more. _Správce_ is the name of
 * the role, so it does not follow the person's gender, which the app does not know.
 */
export function administratorsSentence(names: readonly string[]): string {
  return names.length === 1
    ? `Přístup mění správce: ${names[0]}.`
    : `Přístup mění správci: ${names.join(', ')}.`
}

export function roleLostMessage(administratorCount: number): string {
  let pointer = administratorCount === 1 ? 'uvedeného' : 'uvedené'
  return `Obraťte se na správce ${pointer} níže. Změna se neuložila, protože už nemáte oprávnění správce.`
}

/**
 * Checks the proofreaders' address (`14f`). It can be changed, never cleared: without it the
 * digest would quietly stop. It must be on the domain, because the digest carries the articles'
 * names and a typo in the domain would send them out; an account or a group alike, since the app
 * cannot tell them apart and needs not.
 */
export function checkProofreadersAddress(value: string, domain: string): AddressCheck {
  let email = normalizeEmail(value)
  if (email === '') return { message: 'Zadejte adresu korektorů.', ok: false }
  if (!isEmailShaped(email)) return { message: INVALID_ADDRESS_MESSAGE, ok: false }
  if (!isOnDomain(email, domain)) return { message: OFF_DOMAIN_MESSAGE, ok: false }
  return { email, ok: true }
}

/* `14a`, `14f`, as the copywriter worded them (`tlb36tk0`). The sentences name the access to the
   page _Korektura_ too, which the address decides once proofreaders sign in (cz.vednemesicnik.publikace#82). */
export const PROOFREADERS_TITLE = 'Korektura'
export const PROOFREADERS_LABEL = 'Adresa korektorů'

/** The intro of Přístup an administrator reads (`14a`); proofreaders come in through Korektura. */
export function accessIntro(domain: string): string {
  return tied`Přihlásit se mohou účty @${domain} přidané jmenovitě nebo přes skupinu. Přístup mění jen správci, ostatní části aplikace může používat celá šéfredakce. Přístup ke korektuře určuje adresa v části Korektura. Redakce dostává odkazy.`
}

/** Under a group in Přístup the membership service does not know: what to do, and what it means. */
export function unknownGroupNote(email: string): string {
  return tied`${unknownGroupMessage(email)} Bez ověření členství tato skupina nezajistí přístup k Publikaci.`
}

/**
 * Under the proofreaders' address while the membership service does not know it as a group
 * (`14f`, `unknown_group`). The address is kept: it may be one account, which the service answers
 * in the same way, so the sentence says both.
 */
export function proofreadersUnknownGroupMessage(email: string): string {
  return tied`${unknownGroupMessage(email, { mayBeAccount: true })} Dokud nebude možné ověřit členství, samotné členství ve skupině k přístupu nestačí.`
}

export function proofreadersSectionText(domain: string): string {
  return tied`Adresa určuje, kdo má přístup na stránku Korektura. U skupiny Google ho získají jen členové s účtem na doméně ${domain}. Na uvedenou adresu posílá Publikace také ranní přehled.`
}

export const NO_PROOFREADERS_TEXT = tied`Zatím žádná. Přístup přes adresu korektorů není nastavený a ranní přehled neodejde.`
export const PROOFREADERS_ADMIN_ONLY = tied`Adresu mění správci.`
export const PROOFREADERS_FIELD_LABEL = 'Adresa'

export function proofreadersHint(domain: string): string {
  return tied`Zadejte adresu účtu nebo skupiny Google na doméně ${domain}. U skupiny získají přístup jen členové s účtem na této doméně. Přístup se změní do 10 minut. Další přehled odejde na novou adresu.`
}

export const PROOFREADERS_SAVED = tied`Adresa korektorů je uložená.`
