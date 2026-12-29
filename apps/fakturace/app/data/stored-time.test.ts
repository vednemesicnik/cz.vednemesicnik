import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { storedTime, timeFrom } from './stored-time.ts'

function clock(value: string): Temporal.PlainDateTime {
  return Temporal.PlainDateTime.from(value)
}

describe('a time in the database', () => {
  it('is the UTC instant of what Prague’s clock showed, in winter and in summer', () => {
    assert.equal(storedTime(clock('2026-01-15T10:24')), '2026-01-15T09:24:00.000Z')
    assert.equal(storedTime(clock('2026-07-15T10:24')), '2026-07-15T08:24:00.000Z')
  })

  it('reads back as the same clock time on both sides of the change to summer time', () => {
    for (let value of ['2026-03-29T01:59', '2026-03-29T03:00', '2026-10-25T01:30']) {
      assert.deepEqual(timeFrom(storedTime(clock(value))), clock(value))
    }
  })

  it('takes the first of the two when the hour passes twice', () => {
    assert.equal(storedTime(clock('2026-10-25T02:30')), '2026-10-25T00:30:00.000Z')
    assert.deepEqual(timeFrom('2026-10-25T00:30:00.000Z'), clock('2026-10-25T02:30'))
    assert.deepEqual(timeFrom('2026-10-25T01:30:00.000Z'), clock('2026-10-25T02:30'))
  })

  it('orders as text the way the moments followed each other', () => {
    let before = storedTime(clock('2026-10-25T01:59'))
    let after = storedTime(clock('2026-10-25T03:01'))

    assert.ok(before < after)
  })
})
