/** Why the roster cannot keep a person beside somebody it already has, and what the form says of it. */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { type PersonFieldError, typedEmail } from './public/roster-form.ts'
import { holderOf, isSameName, type RosterPerson } from './roster.ts'

/** Somebody the roster already has, as an error names them. */
export type KnownPerson = Pick<RosterPerson, 'isInNewsroom' | 'name'>

export type PersonConflict =
  /** Each address somebody else has, in the order typed. */
  | { kind: 'email-taken'; taken: (KnownPerson & { email: string })[] }
  /** Somebody of the same name, neither of them with an address. */
  | { kind: 'same-name'; same: KnownPerson }

type Named = { emails: readonly string[]; name: string }

function known({ isInNewsroom, name }: RosterPerson): KnownPerson {
  return { isInNewsroom, name }
}

/**
 * Why the roster cannot keep the person beside the others: an address belongs to one person only,
 * and two people of one name without any address could not be told apart. `null` when it can.
 *
 * @param others - Everybody else on the roster.
 */
export function findConflict(
  others: readonly RosterPerson[],
  person: Named,
): PersonConflict | null {
  let taken = person.emails.flatMap((email) => {
    let holder = holderOf(others, email)
    return holder === null ? [] : [{ ...known(holder), email }]
  })
  if (taken.length > 0) return { kind: 'email-taken', taken }
  if (person.emails.length > 0) return null
  let same = others.find(({ emails, name }) => emails.length === 0 && isSameName(name, person.name))
  return same === undefined ? null : { kind: 'same-name', same: known(same) }
}

export type ConflictForm = {
  /** The address fields as typed. */
  emails: readonly string[]
  /** Where the roster shows the person. */
  hrefOf: (person: KnownPerson) => string
  /** Whether the form adds a person, who may then be the one the roster already has. */
  isNew: boolean
}

/**
 * The errors of a person the roster cannot keep (`16g`): at each address somebody else has, or at
 * the first one of a namesake without any.
 */
export function conflictErrors(
  conflict: PersonConflict,
  { emails, hrefOf, isNew }: ConflictForm,
): PersonFieldError[] {
  let link = (person: KnownPerson) => ({ href: hrefOf(person), text: person.name })
  if (conflict.kind === 'same-name') {
    let { same } = conflict
    let place = same.isInNewsroom
      ? tied` bez e-mailu už v soupisce je pod V redakci.`
      : tied` bez e-mailu už v soupisce je pod Mimo redakci. Pokud se člověk vrací, zvolte Vrátit do redakce.`
    let ask = tied`Doplňte e-mail, pokud jde o jiného člověka. `
    return [{ key: 'email-1', message: [ask, link(same), place] }]
  }
  let typed = emails.map(typedEmail)
  return conflict.taken.map((holder) => ({
    key: `email-${typed.indexOf(holder.email) + 1}`,
    message: [tied`Adresu už má v soupisce `, link(holder), takenText(holder, isNew)],
  }))
}

/** Where the owner of the address is, and what to do; a person being edited is nobody new. */
function takenText({ isInNewsroom }: KnownPerson, isNew: boolean): string {
  let place = isInNewsroom ? tied` (v redakci).` : tied` (mimo redakci).`
  if (!isNew) return tied`${place} Zadejte jinou, nebo tuhle nejdřív v soupisce odeberte.`
  let sameOne = isInNewsroom
    ? tied`Pokud jde o téhož člověka, upravte jeho záznam.`
    : tied`Pokud se člověk vrací, zvolte u jména Vrátit do redakce.`
  return tied`${place} ${sameOne} Jinak zadejte jinou adresu, nebo tuhle nejdřív v soupisce odeberte.`
}
