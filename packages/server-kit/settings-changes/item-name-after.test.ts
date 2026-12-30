import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { itemNameAfter } from './item-name-after.ts'

const ADDED = Temporal.Instant.from('2026-12-17T10:00:00Z')
const NAME_FIELD = 'redakce-name'

function daysLater(days: number): Temporal.Instant {
  return ADDED.add({ hours: 24 * days })
}

/** A change of the name of the item, by the name it had before. */
function named(oldValue: string | null, at: Temporal.Instant, field = NAME_FIELD) {
  return { at, field, oldValue }
}

describe('itemNameAfter', () => {
  it('is today’s name for an item nobody has renamed since', () => {
    let redakce = { name: 'Redakce', nameField: NAME_FIELD }
    let changes = [
      named('Klub', daysLater(1), 'spolek-name'),
      named('redakce@vednemesicnik.test', daysLater(1), 'redakce-group'),
      named(null, ADDED),
    ]
    assert.equal(itemNameAfter(redakce, ADDED, changes), 'Redakce')
    assert.equal(itemNameAfter(redakce, ADDED, []), 'Redakce')
  })

  it('is the name before the next change of it, however many follow', () => {
    let redakce = { name: 'Redakce a web', nameField: NAME_FIELD }
    let changes = [
      named('Redakce', daysLater(4)),
      named('Noviny', daysLater(2)),
      named(null, ADDED),
    ]
    assert.equal(itemNameAfter(redakce, daysLater(1), changes), 'Noviny')
    assert.equal(itemNameAfter(redakce, daysLater(3), changes), 'Redakce')
    assert.equal(itemNameAfter(redakce, daysLater(5), changes), 'Redakce a web')
  })

  it('is the new name where one save changed both', () => {
    let redakce = { name: 'Redakce', nameField: NAME_FIELD }
    let changes = [named('Noviny', daysLater(1)), named(null, ADDED)]
    assert.equal(itemNameAfter(redakce, daysLater(1), changes), 'Redakce')
  })

  it('is the name an item that is gone ended under', () => {
    let changes = [named('Ples', daysLater(9)), named(null, ADDED)]
    assert.equal(itemNameAfter({ name: undefined, nameField: NAME_FIELD }, ADDED, changes), 'Ples')
  })
})
