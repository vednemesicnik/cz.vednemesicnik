import type { KnownPerson, PersonConflict } from './public/roster-form.ts'
import { holderOf, isSameName, type RosterPerson } from './roster.ts'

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
