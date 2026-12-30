/** Czech IBAN: CZ followed by 22 digits. */
const CZECH_IBAN = /^CZ\d{22}$/

/** An IBAN as it is stored, without the spaces a bank writes it with. */
export function plainIban(iban: string): string {
  return iban.replace(/\s/g, '').toUpperCase()
}

/** Whether a `plainIban()` has the shape of a Czech one. */
export function isCzechIban(iban: string): boolean {
  return CZECH_IBAN.test(iban)
}

/** By fours, as a bank writes it, so that a narrow line breaks between them. */
export function groupedIban(iban: string): string {
  return iban.replace(/(.{4})(?=.)/g, '$1 ')
}
