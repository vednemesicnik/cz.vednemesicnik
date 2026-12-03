import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { calendarDate, clockTime } from './time.ts'

describe('times on a screen', () => {
  it('are written on the association’s clock', () => {
    // 20:40 UTC is 21:40 in Prague in winter, and 23:30 UTC is already the next day there.
    assert.equal(clockTime(Temporal.Instant.from('2026-11-23T20:40:00Z')), '21:40')
    assert.equal(clockTime(Temporal.Instant.from('2026-11-23T08:05:00Z')), '9:05')
    assert.equal(calendarDate(Temporal.Instant.from('2026-11-23T23:30:00Z')), '24. 11. 2026')
  })
})
