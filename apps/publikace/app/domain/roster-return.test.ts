import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { placeOfNextPerson, placeOfPerson } from './roster-return.ts'
import { ROSTER_PAGE_SIZE, type RosterPerson } from './roster.ts'

/** People named by their place, so their order is that of their numbers. */
function people(count: number): RosterPerson[] {
  return Array.from({ length: count }, (_, index) => {
    let name = nameAt(index)
    return {
      changedAt: Temporal.Instant.from('2026-12-22T09:00:00Z'),
      changedBy: null,
      cameOn: null,
      emails: [],
      id: name,
      isInNewsroom: true,
      joinedOn: null,
      leftOn: null,
      name,
      roles: [],
    }
  })
}

function nameAt(index: number): string {
  return `Eva Nová${String.fromCharCode(97 + Math.floor(index / 26), 97 + (index % 26))}`
}

function personAt(index: number): Pick<RosterPerson, 'id' | 'name'> {
  return { id: nameAt(index), name: nameAt(index) }
}

function without(count: number, index: number): RosterPerson[] {
  return people(count).filter((_, place) => place !== index)
}

describe('placeOfPerson', () => {
  it('finds the page a person stands on', () => {
    let listed = people(ROSTER_PAGE_SIZE + 1)
    let last = ROSTER_PAGE_SIZE - 1
    assert.deepEqual(placeOfPerson(listed, nameAt(last)), { id: nameAt(last), page: 1 })
    assert.deepEqual(placeOfPerson(listed, nameAt(last + 1)), { id: nameAt(last + 1), page: 2 })
  })

  it('finds nobody whom the list leaves out', () => {
    assert.equal(placeOfPerson(people(3), nameAt(3)), null)
  })
})

describe('placeOfNextPerson', () => {
  it('is the next one, also when they moved over from the next page', () => {
    assert.deepEqual(placeOfNextPerson(without(45, 5), personAt(5)), { id: nameAt(6), page: 1 })
    let last = ROSTER_PAGE_SIZE - 1
    assert.deepEqual(placeOfNextPerson(without(45, last), personAt(last)), {
      id: nameAt(last + 1),
      page: 1,
    })
  })

  it('is the one above at the end of the list, on the page before when theirs is gone', () => {
    assert.deepEqual(placeOfNextPerson(without(45, 44), personAt(44)), { id: nameAt(43), page: 3 })
    let alone = 2 * ROSTER_PAGE_SIZE
    assert.deepEqual(placeOfNextPerson(without(alone + 1, alone), personAt(alone)), {
      id: nameAt(alone - 1),
      page: 2,
    })
  })

  it('is not a namesake who stood before them', () => {
    let listed = people(3).map((person, index) => ({
      ...person,
      id: String(index),
      name: index < 2 ? 'Eva Nová' : 'Eva Nováková',
    }))
    let [first, second, next] = listed
    assert.deepEqual(placeOfNextPerson([first, next], second), { id: '2', page: 1 })
    assert.deepEqual(placeOfNextPerson([second, next], first), { id: '1', page: 1 })
  })

  it('is nobody on an empty list', () => {
    assert.equal(placeOfNextPerson([], personAt(0)), null)
  })
})
