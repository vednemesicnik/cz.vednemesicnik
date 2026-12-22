import type { Donation, Donor, DonorType } from './donation-form.ts'

/** How a donation's stored values read on a page and in what is copied from it. */

/** _Typ dárce_: its tile in the form (`10i`). */
export const DONOR_TYPE_LABELS: Readonly<Record<DonorType, string>> = {
  company: 'Právnická osoba',
  person: 'Fyzická osoba',
  sole_trader: 'Podnikající fyzická osoba',
}

/** The donor's name as the confirmation has it: a person's whole name, or the company's. */
export function donorName(donor: Donor): string {
  return donor.type === 'company' ? donor.companyName : `${donor.firstName} ${donor.lastName}`
}

/** `370 01`, from the five digits stored. */
export function shownPostalCode(postalCode: string): string {
  return `${postalCode.slice(0, 3)} ${postalCode.slice(3)}`
}

/** `Květná 12, 370 01 České Budějovice`: the address in the one line a confirmation has for it. */
export function donorAddress({ city, postalCode, street }: Donation): string {
  return `${street}, ${shownPostalCode(postalCode)} ${city}`
}
