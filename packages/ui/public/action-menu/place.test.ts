import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'
import type { Place, Sides } from './place.ts'
import { measuredPlace } from './place.ts'

const VISIBLE: Sides = { bottom: 800, left: 0, right: 1000, top: 0 }

function box(left: number, top: number, width: number, height: number): Sides {
  return { bottom: top + height, left, right: left + width, top }
}

/** A menu of 200 × 100 px opened from `anchor`, drawn `shift` away from where it was asked for. */
function opened(anchor: Sides, isFromStart: boolean, shift = { left: 0, top: 0 }) {
  let edge = isFromStart ? anchor.left : anchor.right
  let place: Place = {
    edge,
    isFromStart,
    minWidth: null,
    offset: { left: 0, top: 0 },
    top: anchor.bottom + 6,
  }
  let left = isFromStart ? edge : edge - 200
  let drawn = box(left + shift.left, place.top + shift.top, 200, 100)
  return {
    measured: measuredPlace({ anchor, drawn, place, trigger: anchor, visible: VISIBLE }),
    place,
  }
}

describe('measuredPlace', () => {
  it('keeps a menu that stands where it was asked for and fits', () => {
    for (let isFromStart of [true, false]) {
      let { measured, place } = opened(box(500, 100, 40, 40), isFromStart)
      assert.equal(measured, place)
    }
  })

  it('takes a difference under half a pixel for rounding', () => {
    let { measured, place } = opened(box(500, 100, 40, 40), true, { left: 0.3, top: 0.3 })
    assert.equal(measured, place)
  })

  it('says how far a browser drew the menu from either edge, and keeps its place', () => {
    for (let isFromStart of [true, false]) {
      let { measured, place } = opened(box(500, 100, 40, 40), isFromStart, { left: 140, top: 90 })
      assert.deepEqual(measured, { ...place, offset: { left: 140, top: 90 } })
    }
  })

  it('opens above where only there is room, also with the menu drawn elsewhere', () => {
    let { measured } = opened(box(500, 740, 40, 40), false)
    assert.equal(measured.top, 740 - 6 - 100)
    let shifted = opened(box(500, 740, 40, 40), false, { left: 140, top: 700 }).measured
    assert.equal(shifted.top, 740 - 6 - 100)
    assert.deepEqual(shifted.offset, { left: 140, top: 700 })
  })

  it('stays below where there is no room above either', () => {
    let anchor = box(500, 60, 40, 690)
    assert.equal(opened(anchor, false).measured.top, anchor.bottom + 6)
  })

  it('takes the other edge where less of the menu runs off the screen', () => {
    let nearStart = opened(box(20, 100, 40, 40), false).measured
    assert.equal(nearStart.isFromStart, true)
    assert.equal(nearStart.edge, 20)
    let nearEnd = opened(box(900, 100, 80, 40), true).measured
    assert.equal(nearEnd.isFromStart, false)
    assert.equal(nearEnd.edge, 980)
  })

  it('takes the edges from the group and the room above and below from `⋯`', () => {
    let group = box(20, 640, 160, 160)
    let trigger = box(140, 740, 40, 40)
    let place: Place = {
      edge: group.right,
      isFromStart: false,
      minWidth: 160,
      offset: { left: 0, top: 0 },
      top: trigger.bottom + 6,
    }
    let drawn = box(group.right - 200, place.top, 200, 100)
    let measured = measuredPlace({ anchor: group, drawn, place, trigger, visible: VISIBLE })
    assert.deepEqual(measured, { ...place, edge: 20, isFromStart: true, top: 740 - 6 - 100 })
  })
})
