import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { moveOneStep } from './order.ts'

const ORDER = ['a', 'b', 'c']

describe('moveOneStep', () => {
  it('swaps the item with its neighbour, up or down', () => {
    assert.deepEqual(moveOneStep(ORDER, ORDER, 'b', 'up'), ['b', 'a', 'c'])
    assert.deepEqual(moveOneStep(ORDER, ORDER, 'b', 'down'), ['a', 'c', 'b'])
  })

  it('leaves an item at the end it leads to where it is', () => {
    assert.deepEqual(moveOneStep(ORDER, ORDER, 'a', 'up'), ORDER)
    assert.deepEqual(moveOneStep(ORDER, ORDER, 'c', 'down'), ORDER)
  })

  it('refuses an order other than the one seen, or an item not in it', () => {
    assert.equal(moveOneStep(ORDER, ['b', 'a', 'c'], 'a', 'down'), null)
    assert.equal(moveOneStep(ORDER, ['a', 'b'], 'a', 'down'), null)
    assert.equal(moveOneStep(ORDER, ORDER, 'd', 'up'), null)
  })

  it('leaves the order it was given alone', () => {
    let order = [...ORDER]
    moveOneStep(order, ORDER, 'a', 'down')
    assert.deepEqual(order, ORDER)
  })
})
