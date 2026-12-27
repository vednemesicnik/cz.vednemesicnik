import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { administratorRows, isRemovable, type ListedAdministrator } from './administrator-rows.ts'

const MARIE: ListedAdministrator = {
  addedAt: Temporal.Instant.from('2026-12-01T10:00:00Z'),
  addedBy: null,
  addedByName: null,
  displayName: 'Marie Horáková',
  email: 'marie.horakova@vednemesicnik.test',
  id: 'marie',
}
const TOMAS: ListedAdministrator = {
  addedAt: Temporal.Instant.from('2026-12-02T23:30:00Z'),
  addedBy: MARIE.email,
  addedByName: 'Marie Horáková',
  displayName: null,
  email: 'tomas.dvorak@vednemesicnik.test',
  id: 'tomas',
}

function rowsOf(administrators: ListedAdministrator[], self = MARIE.email) {
  return administratorRows(administrators, { removeHref: (id) => `/${id}/remove`, self })
}

describe('isRemovable', () => {
  it('is anybody but oneself, while more than one is listed', () => {
    assert.equal(isRemovable(TOMAS, [MARIE, TOMAS], MARIE.email), true)
    assert.equal(isRemovable(MARIE, [MARIE, TOMAS], MARIE.email), false)
    assert.equal(isRemovable(TOMAS, [TOMAS], MARIE.email), false)
  })
})

describe('administratorRows', () => {
  it('keeps the order, says the day in Prague and leads to the removal of the others', () => {
    assert.deepEqual(rowsOf([MARIE, TOMAS]), [
      {
        addedBy: null,
        addedOn: '1. 12. 2026',
        displayName: 'Marie Horáková',
        email: MARIE.email,
        isSelf: true,
        removeHref: undefined,
      },
      {
        addedBy: 'Marie Horáková',
        addedOn: '3. 12. 2026',
        displayName: null,
        email: TOMAS.email,
        isSelf: false,
        removeHref: '/tomas/remove',
      },
    ])
  })

  it('names who added them by address while the name is unknown, and nobody when not stored', () => {
    let { addedBy: _addedBy, addedByName: _addedByName, ...unstored } = TOMAS
    let [byAddress, byNobody] = rowsOf([{ ...TOMAS, addedByName: null }, unstored])
    assert.equal(byAddress?.addedBy, MARIE.email)
    assert.equal(byNobody?.addedBy, undefined)
  })
})
