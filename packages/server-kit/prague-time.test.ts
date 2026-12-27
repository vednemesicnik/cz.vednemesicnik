import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { formatDayGenitive } from './prague-time.ts'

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
