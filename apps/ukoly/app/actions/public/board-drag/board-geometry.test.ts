import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isInside, landingPlace, refusalPlace } from './board-geometry.ts'

describe('a card dragged over a board (12b, 12d)', () => {
  it('is over one column alone, the one under the pointer', () => {
    let left = { bottom: 500, left: 0, right: 216, top: 100 }
    let right = { bottom: 500, left: 216, right: 432, top: 100 }
    assert.deepEqual(
      [left, right].map((box) => isInside(box, { x: 216, y: 100 })),
      [false, true],
    )
    assert.equal(isInside(left, { x: 10, y: 99 }), false)
    assert.equal(isInside(left, { x: 10, y: 500 }), false)
  })

  it('lands after the cards whose middle the pointer has passed', () => {
    let cards = [
      { bottom: 60, top: 0 },
      { bottom: 208, top: 68 },
    ]
    let places = [-20, 29, 30, 137, 138, 900].map((pointerY) => landingPlace(cards, pointerY))
    assert.deepEqual(places, [0, 0, 1, 1, 2, 2])
    assert.equal(landingPlace([], 50), 0)
  })

  it('says why not under the card, and over it at the end of the window', () => {
    let window = { height: 600, width: 1000 }
    let card = { bottom: 300, left: 400, right: 600, top: 200 }
    assert.deepEqual(refusalPlace(card, 50, window), { left: 400, top: 306 })
    let low = { ...card, bottom: 560, top: 460 }
    assert.deepEqual(refusalPlace(low, 50, window), { left: 400, top: 404 })
  })

  it('keeps the sentence whole beside the edges of the window', () => {
    let window = { height: 600, width: 1000 }
    let card = { bottom: 300, left: 900, right: 1100, top: 200 }
    assert.equal(refusalPlace(card, 50, window).left, 792)
    assert.equal(refusalPlace({ ...card, left: -90, right: 110 }, 50, window).left, 8)
  })
})
