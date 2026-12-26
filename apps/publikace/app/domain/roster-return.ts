/** Where the list opens after a change of a person (`16y`). */

import { type ListPlace, placeOf, placeOfSuccessor } from '@vednemesicnik/server-kit/list-pages.ts'

import { byPlace, ROSTER_PAGE_SIZE, type RosterPerson } from './roster.ts'

/** Where the person stands among `listed`, or `null` when the filter or the search leaves them out. */
export function placeOfPerson(listed: readonly RosterPerson[], id: string): ListPlace | null {
  return placeOf(listed, id, ROSTER_PAGE_SIZE)
}

/**
 * Who took the place of somebody who left `listed`, where they stood under `name`: the next one in
 * its order, the last one when they stood at its end, `null` when nobody is left.
 */
export function placeOfNextPerson(
  listed: readonly RosterPerson[],
  left: Pick<RosterPerson, 'id' | 'name'>,
): ListPlace | null {
  return placeOfSuccessor(listed, (person) => byPlace(person, left) >= 0, ROSTER_PAGE_SIZE)
}
