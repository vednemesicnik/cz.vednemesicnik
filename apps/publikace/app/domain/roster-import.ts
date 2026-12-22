/**
 * What an import of the newsroom's sheet does to the roster (`16j`, `16k`): whom it adds, whom the
 * roster has already, and what it says of the rows it could not take whole.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { emailShapeMessage } from './public/email-address.ts'
import { MAX_PERSON_NAME_LENGTH } from './public/roster-form.ts'
import type { SheetRow } from './public/roster-sheets.ts'
import { isSame, type RosterPerson, sharedEmail } from './roster.ts'

/** A role as the sheet's list `Role` gives it, in the web's order. */
export type SheetRole = { name: string; webLabel: string }

/** A person the import adds, the roles by their names. */
export type ImportedPerson = {
  emails: string[]
  isInNewsroom: boolean
  name: string
  roleNames: string[]
}

/** A row the import did not take whole: its number in the sheet and what happened to it. */
export type Reservation = { message: string; name: string; row: number }

export type ImportPlan = {
  /** How many people of the sheet the roster has already. */
  known: number
  people: ImportedPerson[]
  reservations: Reservation[]
}

const IN_NEWSROOM = 'V redakci'
/** Whom the yearly question got no answer from is outside the newsroom as well. */
const OUTSIDE: readonly string[] = ['Mimo redakci', 'Vyřazení bez odpovědi']

/** The sheet's roles by `Pořadí`, a row without a number last, a repeated name once. */
export function sheetRoles(rows: readonly SheetRow[]): SheetRole[] {
  let order = ({ cells }: SheetRow) =>
    /^\d+$/.test(cells['Pořadí'] ?? '') ? Number(cells['Pořadí']) : Number.MAX_SAFE_INTEGER
  let roles = new Map<string, SheetRole>()
  for (let row of rows.toSorted((left, right) => order(left) - order(right))) {
    let name = row.cells.Role ?? ''
    if (!roles.has(name)) roles.set(name, { name, webLabel: row.cells['Označení na webu'] || name })
  }
  return [...roles.values()]
}

type Known = Pick<RosterPerson, 'emails' | 'isInNewsroom' | 'name'>

/** People found by a name or an address without going through all of them for every row. */
type PeopleIndex<Person> = {
  add(person: Person): void
  /** The first one with the address. */
  withEmail(email: string): Person | undefined
  withName(name: string): readonly Person[]
}

function indexPeople<Person extends Pick<Known, 'emails' | 'name'>>(
  people: readonly Person[],
): PeopleIndex<Person> {
  let byEmail = new Map<string, Person>()
  let byName = new Map<string, Person[]>()
  let index: PeopleIndex<Person> = {
    add(person) {
      byName.set(person.name, [...index.withName(person.name), person])
      for (let email of person.emails) if (!byEmail.has(email)) byEmail.set(email, person)
    },
    withEmail: (email) => byEmail.get(email),
    withName: (name) => byName.get(name) ?? [],
  }
  for (let person of people) index.add(person)
  return index
}

/**
 * Goes through the sheet's rows against the people on the roster before this import.
 *
 * A row is somebody the roster has when the names are the same and so is an address, or neither has
 * one (`isSame`). When only the name or only an address is the same, nobody can tell from the
 * sheet, so the row is left to a person: a renamed one would otherwise be added twice. Among
 * themselves, the sheet's rows are only held to that same rule: it lists people, so two of them may
 * share an address, or a name with another address or with none.
 *
 * @param roleNames - Every role a person can have, those of the sheet and those kept from before.
 */
export function planImport(
  rows: readonly SheetRow[],
  roster: readonly Known[],
  roleNames: ReadonlySet<string>,
): ImportPlan {
  let plan: ImportPlan = { known: 0, people: [], reservations: [] }
  let onRoster = indexPeople(roster)
  let taken = indexPeople<ImportedPerson & { row: number }>([])

  for (let { cells, row } of rows) {
    let name = cells['Jméno'] ?? ''
    let reserve = (message: string) => plan.reservations.push({ message, name, row })
    if (name === '') {
      reserve(NO_NAME_MESSAGE)
      continue
    }
    if ([...name].length > MAX_PERSON_NAME_LENGTH) {
      reserve(LONG_NAME_MESSAGE)
      continue
    }

    let { hasEmailCell, notes, person } = readPerson(cells, name, roleNames)
    let twin = taken.withName(name).find((other) => isSame(other, person))
    if (twin !== undefined) {
      reserve(repeatedRowMessage(sharedEmail(twin, person), twin.row))
      continue
    }
    let known = knownAs(person, hasEmailCell, onRoster)
    if (known.kind === 'doubtful') {
      reserve(known.message)
      continue
    }
    taken.add({ ...person, row })
    if (known.kind === 'new') plan.people.push(person)
    else plan.known += 1

    let said = notes.filter((note) => !note.isAboutState || !known.isInNewsroom)
    if (said.length > 0) reserve(said.map((note) => note.message).join(' '))
  }
  return plan
}

type Note = { isAboutState: boolean; message: string }

function readPerson(
  cells: Record<string, string>,
  name: string,
  roleNames: ReadonlySet<string>,
): { hasEmailCell: boolean; notes: Note[]; person: ImportedPerson } {
  let notes: Note[] = []
  let note = (message: string, isAboutState = false) => notes.push({ isAboutState, message })

  let roles = partsOf(cells.Role ?? '', /,/)
  let unknown = roles.filter((role) => !roleNames.has(role))
  if (unknown.length > 0) note(unknownRolesMessage(unknown))

  let emails = partsOf((cells['E-mail'] ?? '').toLowerCase(), /[,;\s]/)
  let isKept = (email: string) => emailShapeMessage(email) === null
  for (let email of emails.filter((address) => !isKept(address))) note(invalidEmailMessage(email))

  let state = cells.Stav ?? ''
  if (state !== IN_NEWSROOM && !OUTSIDE.includes(state)) note(unknownStateMessage(state), true)

  return {
    hasEmailCell: emails.length > 0,
    notes,
    person: {
      emails: emails.filter(isKept),
      isInNewsroom: state === IN_NEWSROOM,
      name,
      roleNames: roles.filter((role) => roleNames.has(role)),
    },
  }
}

function partsOf(text: string, separator: RegExp): string[] {
  return [...new Set(text.split(separator).map((part) => part.trim()))].filter(Boolean)
}

type Standing =
  | { isInNewsroom: boolean; kind: 'known' }
  | { isInNewsroom: false; kind: 'new' }
  | { kind: 'doubtful'; message: string }

/** @param hasEmailCell - Whether the sheet gave any address, a refused one too. */
function knownAs(
  person: ImportedPerson,
  hasEmailCell: boolean,
  roster: PeopleIndex<Known>,
): Standing {
  let namesakes = roster.withName(person.name)
  let same = namesakes.find((other) => isSame(other, person))
  if (same !== undefined) return { isInNewsroom: same.isInNewsroom, kind: 'known' }
  if (namesakes.length > 0) {
    return { kind: 'doubtful', message: sameNameMessage(person, hasEmailCell, namesakes) }
  }

  for (let email of person.emails) {
    let other = roster.withEmail(email)
    if (other !== undefined) {
      return { kind: 'doubtful', message: sameEmailMessage(email, other.name) }
    }
  }
  return { isInNewsroom: false, kind: 'new' }
}

const NO_NAME_MESSAGE = 'Nepřevedeno. Chybí jméno.'
const LONG_NAME_MESSAGE = 'Nepřevedeno. Jméno má víc než 100 znaků.'

/** Why a namesake is not taken for the same person: what of the addresses differs or is missing. */
function sameNameMessage(
  person: ImportedPerson,
  hasEmailCell: boolean,
  namesakes: readonly Known[],
): string {
  if (person.emails.length > 0) {
    return namesakes.some((other) => other.emails.length > 0)
      ? tied`Nepřevedeno. V soupisce je stejné jméno s jinou e-mailovou adresou. Ověřte, jestli jde o stejného člověka.`
      : tied`Nepřevedeno. V soupisce je stejné jméno bez e-mailové adresy. Ověřte, jestli jde o stejného člověka.`
  }
  return hasEmailCell
    ? tied`Nepřevedeno. V soupisce je stejné jméno. Ověřte, jestli jde o stejného člověka.`
    : tied`Nepřevedeno. V soupisce je stejné jméno, ale v tabulce chybí e-mailová adresa. Ověřte, jestli jde o stejného člověka.`
}

function unknownRolesMessage(roles: readonly string[]): string {
  let quoted = roles.map((role) => `„${role}“`)
  return quoted.length === 1
    ? tied`Převedeno bez role ${quoted[0]}. V listu Role chybí.`
    : tied`Převedeno bez rolí ${quoted.slice(0, -1).join(', ')} a ${quoted.at(-1)}. V listu Role chybějí.`
}

function invalidEmailMessage(email: string): string {
  return tied`Převedeno bez adresy ${email}. Adresa nemá platný tvar.`
}

function unknownStateMessage(state: string): string {
  return state === ''
    ? tied`Převedeno se stavem Mimo redakci. V souboru stav chybí.`
    : tied`Převedeno se stavem Mimo redakci. Stav „${state}“ se nepodařilo rozpoznat.`
}

function repeatedRowMessage(email: string | null, row: number): string {
  return email === null
    ? tied`Nepřevedeno. Stejné jméno bez adresy má i řádek ${row}.`
    : tied`Nepřevedeno. Stejné jméno a adresu ${email} má i řádek ${row}.`
}

function sameEmailMessage(email: string, name: string): string {
  return tied`Nepřevedeno. Adresu ${email} má v soupisce i ${name}. Ověřte, jestli jde o stejného člověka.`
}
