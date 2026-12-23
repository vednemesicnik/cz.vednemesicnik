import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { moveOf, moveTo } from './order.server.ts'
import { newRowId } from './row-id.server.ts'

const ORDER = ['a', 'b', 'c', 'd']

describe('moveTo', () => {
  it('swaps the item with its neighbour, up or down', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'b', 'up'), ['b', 'a', 'c', 'd'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'b', 'down'), ['a', 'c', 'b', 'd'])
  })

  it('puts it at the place it was dragged to, either way', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'd', 1), ['a', 'd', 'b', 'c'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 2), ['b', 'c', 'a', 'd'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'b', 1), ORDER)
  })

  it('keeps it within the list', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 'up'), ORDER)
    assert.deepEqual(moveTo(ORDER, ORDER, 'd', 'down'), ORDER)
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 9), ['b', 'c', 'd', 'a'])
  })

  it('refuses an order other than the one seen, or an item not in it', () => {
    assert.equal(moveTo(ORDER, ['b', 'a', 'c', 'd'], 'a', 'down'), null)
    assert.equal(moveTo(ORDER, ['a', 'b'], 'a', 'down'), null)
    assert.equal(moveTo(ORDER, ORDER, 'e', 'up'), null)
  })

  it('leaves the order it was given alone', () => {
    let order = [...ORDER]
    moveTo(order, ORDER, 'a', 'down')
    assert.deepEqual(order, ORDER)
  })
})

describe('moveOf', () => {
  let ids = [newRowId(), newRowId()]
  let sent = (fields: Record<string, string>) => {
    let form = new FormData()
    for (let [name, value] of Object.entries({ seen: ids.join(','), ...fields })) {
      form.set(name, value)
    }
    return moveOf({ get: () => form })
  }

  it('reads a press of a button, whose form leaves the place empty', () => {
    assert.deepEqual(sent({ direction: 'up', to: '' }), { seen: ids, to: 'up' })
    assert.deepEqual(sent({ direction: 'down' }), { seen: ids, to: 'down' })
  })

  it('reads the place a drag ended at', () => {
    assert.deepEqual(sent({ to: '0' }), { seen: ids, to: 0 })
  })

  it('refuses anything else', () => {
    assert.equal(sent({}), null)
    assert.equal(sent({ direction: 'sideways' }), null)
    assert.equal(sent({ direction: 'up', to: '-1' }), null)
    assert.equal(sent({ direction: 'up', seen: 'a,b' }), null)
    assert.equal(sent({ direction: 'up', seen: '' }), null)
  })
})
