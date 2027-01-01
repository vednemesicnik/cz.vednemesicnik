/**
 * The unit code list — what the MJ column offers.
 *
 * A maintained list rather than a free-text box, because a unit typed on a line is a
 * word repeated across a year of documents: "ks", "Ks", "kus" and "kusů" all look
 * fine on the invoice they are on, and look like three different people once a
 * customer has a folder of them. The recurring items table came to the same
 * conclusion first, for the sharper version of the reason — a rule writes its unit
 * onto every invoice it ever produces.
 *
 * Kept in Nastavení rather than hard-coded here, because what an association bills
 * in is not something this file can know: a workshop bills "hod", a magazine bills
 * "výtisk" and a landlord bills "měs". {@link DEFAULT_UNITS} is a starting point,
 * not a vocabulary.
 *
 * ## Why removing a unit is safe
 *
 * An invoice stores the unit it was written with, as text, exactly like it stores
 * its own copy of the customer's address. Taking "výtisk" out of the list changes
 * what new lines can be written in; it cannot reach back into a document that was
 * already issued. That is what makes this an editable list rather than a schema.
 */

/** What a fresh installation starts with — the units this app was written for. */
export const DEFAULT_UNITS = ['ks', 'hod', 'den', 'měs', 'sada', 'km', 'kg', 'l']

/**
 * More than a code list needs, and few enough that the select stays a select. The
 * cap exists so a form nobody typed cannot turn the items table into a
 * thousand-option dropdown.
 */
export const MAX_UNITS = 40

/** Longer than this is a description, not a unit. */
export const MAX_UNIT_LENGTH = 12

/**
 * What the empty choice reads as in the select.
 *
 * A line may carry no unit at all — a paušál, a grant or a gift is not measured in
 * anything, and "1 ks" of one would be invented. The dash is a value, not a
 * placeholder: choosing it means "no unit", and a blank unit does not print on the
 * document, so the line comes out as a quantity and an amount.
 */
export const NO_UNIT_LABEL = '—'

/**
 * Cleans one typed unit. Inner whitespace is collapsed rather than rejected —
 * "norm. strana" is a unit somebody will type, and it is not our business to argue.
 */
export function normaliseUnit(value: string): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The list as it will be stored: cleaned, without blanks, without duplicates, and
 * in the order it was given.
 *
 * Duplicates are compared case-insensitively, so "Hod" after "hod" is dropped rather
 * than kept as a second entry that prints differently — the whole point of the list
 * is that one unit has one spelling. The first spelling wins, because it is the one
 * already on the documents.
 */
export function readUnits(values: string[]): string[] {
  let seen = new Set<string>()
  let units: string[] = []

  for (let value of values) {
    let unit = normaliseUnit(value)
    if (unit === '' || unit.length > MAX_UNIT_LENGTH) continue

    let key = unit.toLocaleLowerCase('cs')
    if (seen.has(key)) continue

    seen.add(key)
    units.push(unit)
    if (units.length === MAX_UNITS) break
  }

  return units
}

/**
 * The options one row's select has to offer: the list, plus whatever that row is
 * already set to.
 *
 * Without the second half, opening an old invoice whose line says "výtisk" — a unit
 * since taken out of the list — would show it as "ks" and save it that way on the
 * next submit. A select can only ever submit what it renders, so the row's own value
 * has to be in there, list or no list.
 */
export function unitOptions(units: string[], current: string): string[] {
  let unit = normaliseUnit(current)
  if (unit === '' || units.some((known) => known === unit)) return units

  return [...units, unit]
}

/** The unit a new item starts with: `ks` while Settings offer it, otherwise none. */
export function startingUnit(units: readonly string[]): string {
  return units.includes('ks') ? 'ks' : ''
}
