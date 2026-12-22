import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  atTime,
  calendarDate,
  calendarMoment,
  clockTime,
  parseStamp,
  pragueDate,
  stamp,
} from './time.ts'

describe('times on a screen', () => {
  it('are written on the association’s clock', () => {
    // 20:40 UTC is 21:40 in Prague in winter, and 23:30 UTC is already the next day there.
    assert.equal(clockTime(Temporal.Instant.from('2026-11-23T20:40:00Z')), '21:40')
    assert.equal(clockTime(Temporal.Instant.from('2026-11-23T08:05:00Z')), '9:05')
    assert.equal(calendarDate(Temporal.Instant.from('2026-11-23T23:30:00Z')), '24. 11. 2026')
  })
})

describe('a time with its preposition', () => {
  it('reads ve or v by the hour on the association’s clock, not by UTC', () => {
    // 13:38 UTC is 14:38 in Prague in winter: ve. 07:12 UTC is 8:12: v.
    assert.equal(atTime(Temporal.Instant.from('2026-12-05T13:38:00Z')), 've 14:38')
    assert.equal(atTime(Temporal.Instant.from('2026-12-05T07:12:00Z')), 'v\u00a08:12')
    // 18:59 UTC is 19:59 (v) and 19:00 UTC is 20:00 (ve).
    assert.equal(atTime(Temporal.Instant.from('2026-12-05T18:59:00Z')), 'v\u00a019:59')
    assert.equal(atTime(Temporal.Instant.from('2026-12-05T19:00:00Z')), 've 20:00')
  })
})

describe('a moment within a sentence', () => {
  it('is the day and the time with its preposition', () => {
    assert.equal(
      calendarMoment(Temporal.Instant.from('2026-12-22T13:05:00Z')),
      '22. 12. 2026 ve 14:05',
    )
  })
})

describe('stamps', () => {
  it('read back what they wrote, and nothing from a flash that is not one', () => {
    let instant = Temporal.Instant.from('2026-12-05T13:38:00Z')
    assert.ok(parseStamp(stamp(instant))?.equals(instant))
    assert.equal(parseStamp(undefined), null)
    assert.equal(parseStamp('ve 14:38'), null)
  })
})

describe('a date for another app', () => {
  it('is the day on the association’s clock, written as ISO', () => {
    assert.equal(pragueDate(Temporal.Instant.from('2026-11-23T23:30:00Z')), '2026-11-24')
    assert.equal(pragueDate(Temporal.Instant.from('2026-07-01T21:59:00Z')), '2026-07-01')
  })
})
