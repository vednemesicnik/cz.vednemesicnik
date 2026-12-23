/** Where the list opens after a change of a person (`16y`). */

import { byPlace, ROSTER_PAGE_SIZE, type RosterPerson } from './roster.ts'

/** A person on the list and the page they stand on. */
export type ListPlace = { id: string; page: number }

function placeAt(listed: readonly RosterPerson[], index: number): ListPlace | null {
  let person = listed[index]
  return person === undefined
    ? null
    : { id: person.id, page: Math.floor(index / ROSTER_PAGE_SIZE) + 1 }
}

/** Where the person stands among `listed`, or `null` when the filter or the search leaves them out. */
export function placeOfPerson(listed: readonly RosterPerson[], id: string): ListPlace | null {
  return placeAt(
    listed,
    listed.findIndex((person) => person.id === id),
  )
}

/**
 * Who took the place of somebody who left `listed`, where they stood under `name`: the next one in
 * its order, the last one when they stood at its end, `null` when nobody is left.
 */
export function placeOfSuccessor(
  listed: readonly RosterPerson[],
  left: Pick<RosterPerson, 'id' | 'name'>,
): ListPlace | null {
  let next = listed.findIndex((person) => byPlace(person, left) >= 0)
  return placeAt(listed, next === -1 ? listed.length - 1 : next)
}
