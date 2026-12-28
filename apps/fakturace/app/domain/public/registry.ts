import type { BillingParty } from '../invoice.ts'

/**
 * Filling a billing party from the business register (ARES) — what may be asked, what comes
 * back, and what it writes.
 *
 * In `public/` because the invoice form's island decides the same things in the browser that
 * the controller decides on a round trip without JavaScript, and `9c/5` asks for one outcome
 * whichever of the two ran — the three found branches included.
 */

/**
 * The value of *Načíst z ARES*, which is a submit button of the invoice form.
 *
 * The island reads it off the button it intercepts and the controller off the round trip that
 * runs when nothing intercepted it, so the two cannot come to name different acts.
 */
export const LOOKUP_REGISTRY_INTENT = 'lookup-registry'

/** Eight digits, after whitespace — what the invoice form and the customer card both accept. */
const ICO_PATTERN = /^\d{8}$/

/** What the register holds about a party, in the shape the form's billing block takes it. */
export type RegisteredParty = {
  city: string
  name: string
  street: string
  /** `''` when the register gives none, which it does for a party not registered for VAT. */
  taxNumber: string
  zip: string
}

/**
 * The register's answer.
 *
 * `not-found` is a fact about the value and `unreachable` a fact about the service, and `9c/5`
 * draws them apart for that reason: grey and no frame for the first, amber for the second.
 * `unreachable` covers a timeout and an error answer alike.
 */
export type RegistryLookup =
  | { party: RegisteredParty; status: 'found' }
  | { status: 'not-found' }
  | { status: 'unreachable' }

/**
 * What the form says under the IČO row once an answer has landed.
 *
 * `found` splits three ways on the DIČ (`9c/5`, 17 Sep 2026): the register gave one; it gave
 * none and one stood in the field before; it gave none and the field was already empty.
 * *„Odstraněno se ukáže jen tehdy, když opravdu něco zmizelo"* — so the branch needs the DIČ as
 * it was before the fill, and that is why the note is worked out here rather than read off the
 * answer.
 */
export type RegistryNote =
  | 'found'
  | 'found-tax-number-removed'
  | 'found-without-tax-number'
  | 'not-found'
  | 'unreachable'

/** The IČO as a lookup takes it: with the spaces somebody typed for legibility gone. */
export function normalizeIco(raw: string): string {
  return raw.replace(/\s/g, '')
}

/** Whether an IČO has the shape one can have — and so whether it is worth asking the register about. */
export function isWellFormedIco(raw: string): boolean {
  return ICO_PATTERN.test(normalizeIco(raw))
}

/**
 * The billing block after a found party is written into it.
 *
 * The whole block, over whatever stands in it — `9c/5` puts the fill under the rule `5a` gave
 * *Načíst* on 20 Aug 2026: one record's name beside another's address is not a party. The DIČ
 * goes with it for the same reason, and an empty one empties the field: left standing, a VAT
 * payer's DIČ would stay on the next party's invoice.
 *
 * The IČO is the one asked about, so it stays as typed, only without its spaces.
 */
export function fillFromRegistry(block: BillingParty, party: RegisteredParty): BillingParty {
  return {
    city: party.city,
    identificationNumber: normalizeIco(block.identificationNumber),
    name: party.name,
    street: party.street,
    taxNumber: party.taxNumber,
    zip: party.zip,
  }
}

/** Which sentence an answer earns, given the DIČ that stood in the field before it landed. */
export function registryNote(lookup: RegistryLookup, taxNumberBefore: string): RegistryNote {
  if (lookup.status !== 'found') return lookup.status
  if (lookup.party.taxNumber !== '') return 'found'

  return taxNumberBefore.trim() === '' ? 'found-without-tax-number' : 'found-tax-number-removed'
}
