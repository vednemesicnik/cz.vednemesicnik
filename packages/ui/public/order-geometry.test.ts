import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { landingPlace, lowestTop, scrollStep } from './order-geometry.ts'

const HEIGHTS = [60, 60, 100, 60]

describe('landingPlace', () => {
  it('keeps a row that was not moved where it stands', () => {
    assert.deepEqual(
      [0, 60, 120, 220].map((top, from) => landingPlace(HEIGHTS, from, top)),
      [0, 1, 2, 3],
    )
  })

  it('goes past a row once the top edge passes its middle, down and up at the same line', () => {
    assert.equal(landingPlace(HEIGHTS, 0, 30), 0)
    assert.equal(landingPlace(HEIGHTS, 0, 31), 1)
    assert.equal(landingPlace(HEIGHTS, 0, 110), 1)
    assert.equal(landingPlace(HEIGHTS, 0, 111), 2)
    assert.equal(landingPlace(HEIGHTS, 3, 91), 2)
    assert.equal(landingPlace(HEIGHTS, 3, 90), 1)
  })

  it('reaches both ends of the list', () => {
    assert.equal(landingPlace(HEIGHTS, 2, 0), 0)
    assert.equal(landingPlace(HEIGHTS, 0, lowestTop(HEIGHTS, 0)), 3)
  })
})

describe('scrollStep', () => {
  let list = { bottom: 2000, top: -400, windowHeight: 800 }

  it('scrolls towards the edge the pointer is at, faster closer to it', () => {
    assert.equal(scrollStep({ ...list, pointer: 32 }), -6)
    assert.equal(scrollStep({ ...list, pointer: 768 }), 6)
    assert.equal(scrollStep({ ...list, pointer: 900 }), 12)
  })

  it('stays still between the edges', () => {
    assert.equal(scrollStep({ ...list, pointer: 400 }), 0)
  })

  it('stops where the list ends', () => {
    assert.equal(scrollStep({ ...list, pointer: 10, top: 80 }), 0)
    assert.equal(scrollStep({ ...list, bottom: 700, pointer: 790 }), 0)
  })
})
