import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { formatDateTime, formatDayGenitive } from './prague-time.ts'

describe('formatDateTime', () => {
  it('writes the date and the time on the Prague clock, the hour unpadded', () => {
    let summer = Temporal.Instant.from('2026-08-15T06:41:00Z')
    let winter = Temporal.Instant.from('2026-12-31T23:05:00Z')

    assert.equal(formatDateTime(summer), '15. 8. 2026, 8:41')
    assert.equal(formatDateTime(winter), '1. 1. 2027, 0:05')
  })

  it('writes both passes of the repeated hour in October alike', () => {
    let first = Temporal.Instant.from('2026-10-25T00:30:00Z')
    let second = Temporal.Instant.from('2026-10-25T01:30:00Z')

    assert.equal(formatDateTime(first), '25. 10. 2026, 2:30')
    assert.equal(formatDateTime(second), '25. 10. 2026, 2:30')
  })
})

describe('formatDayGenitive', () => {
  it('declines every day of the week as after do', () => {
    let monday = Temporal.PlainDate.from('2026-11-30')
    let week = Array.from({ length: 7 }, (_, days) => formatDayGenitive(monday.add({ days })))
    assert.deepEqual(week, [
      'pondělí 30. listopadu',
      'úterý 1. prosince',
      'středy 2. prosince',
      'čtvrtka 3. prosince',
      'pátku 4. prosince',
      'soboty 5. prosince',
      'neděle 6. prosince',
    ])
  })
})
