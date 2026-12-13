import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { figureParts } from './figure-parts.ts'
import { EASING, roll } from './roll.ts'

function turnsBetween(from: number, to: number) {
  let counts = (value: number) => figureParts(value, 'en-US', undefined, 5).counts
  return roll(counts(from), counts(to))
}

/** The digits each wheel turns by, the ten thousands first. */
function steps(from: number, to: number): number[] {
  return [4, 3, 2, 1, 0].map((place) => turnsBetween(from, to).get(place)!.steps)
}

/** The values of a `linear()` easing, at even times from the start to the end. */
function values(easing: string | undefined): number[] {
  assert.ok(easing)
  return easing.slice('linear('.length, -1).split(', ').map(Number)
}

describe('roll', () => {
  it('turns the places above the units with them', () => {
    assert.deepEqual(steps(1299, 1300), [0, 0, 1, 1, 1])
    assert.deepEqual(steps(1300, 1299), [0, 0, -1, -1, -1])
    assert.deepEqual(steps(7, 12), [0, 0, 0, 1, 5])
  })

  it('turns no wheel by more than nineteen digits, and those under the driver once round', () => {
    assert.deepEqual(steps(600, 1200), [0, 1, 6, 10, 10])
    assert.deepEqual(steps(1200, 600), [0, -1, -6, -10, -10])
    assert.deepEqual(steps(150, 1200), [0, 1, 11, 15, 10])
    assert.deepEqual(steps(0, 99999), [9, 19, 19, 19, 19])
  })

  it('stands still when the number does not change', () => {
    assert.deepEqual(steps(1200, 1200), [0, 0, 0, 0, 0])
  })

  it('turns the thousands only while the hundreds pass from 9 to 0', () => {
    let { showing, turning } = turnsBetween(600, 1200).get(3)!
    assert.equal(showing, turning)

    /* The hundreds go from 6 to 12 and stand at 9 halfway and at 10 after two thirds. */
    let hundreds = values(EASING).map((progress) => 6 + 6 * progress)
    for (let [index, value] of values(turning).entries()) {
      let expected = Math.min(Math.max(hundreds[index]! - 9, 0), 1)
      assert.ok(Math.abs(value - expected) < 0.005, `${hundreds[index]}: ${value}`)
    }
  })

  it('makes room for the thousands before they come, and closes it after they leave', () => {
    let rising = turnsBetween(600, 1200).get(3)!
    let opening = values(rising.opening)
    let arrived = values(rising.showing).indexOf(1)
    assert.equal(opening[0], 0)
    assert.ok(opening[5]! > 0)
    assert.equal(opening.indexOf(1), arrived)

    let falling = turnsBetween(1200, 600).get(3)!
    assert.equal(values(falling.opening).at(-1), 1)
    assert.ok(values(falling.opening).indexOf(1) > values(falling.showing).indexOf(1))
  })

  it('hides the thousands as the hundreds pass back from 0 to 9', () => {
    let showing = values(turnsBetween(1200, 600).get(3)!.showing)
    assert.equal(showing[0], 0)
    assert.equal(showing.at(-1), 1)
    /* From 12 the hundreds are at 10 after a third, so nothing happens before that. */
    assert.equal(showing[5], 0)
  })

  it('shows a digit in full once it stands at 1, though it turns on', () => {
    let { showing, turning } = turnsBetween(5, 21).get(1)!
    let at = values(turning).indexOf(0.5)
    assert.notEqual(at, -1)
    assert.equal(values(showing)[at], 1)
  })

  it('starts a decimal place that was not written at its digit', () => {
    let whole = figureParts(5, 'en-US', undefined, 1).counts
    let decimal = figureParts(5.5, 'en-US', undefined, 1).counts
    assert.equal(roll(whole, decimal).get(-1)!.steps, 0)
  })

  it('turns the units while the decimal places under them are written anew', () => {
    let rounded = figureParts(1235, 'en-US', undefined, 5).counts
    let exact = figureParts(1234.5, 'en-US', { minimumFractionDigits: 2 }, 5).counts
    let units = roll(rounded, exact).get(0)!
    assert.equal(units.steps, -1)
    assert.equal(units.turning, undefined)
  })

  it('sets off and settles softly, and never passes the end', () => {
    let progress = values(EASING)
    assert.equal(progress[0], 0)
    assert.equal(progress.at(-1), 1)
    for (let [index, value] of progress.entries()) {
      if (index > 0) assert.ok(value >= progress[index - 1]!, `${value} at ${index}`)
    }
    let speeds = progress.slice(1).map((value, index) => value - progress[index]!)
    let fastest = Math.max(...speeds)
    assert.ok(speeds[0]! < fastest / 2)
    assert.ok(speeds.at(-1)! < fastest / 20)
  })
})
