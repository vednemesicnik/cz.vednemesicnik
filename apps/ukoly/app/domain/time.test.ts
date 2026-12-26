import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { shortSinceText, sinceText } from './time.ts'

const NOW = Temporal.Instant.from('2026-12-01T15:00:00Z')

describe('since when', () => {
  it('names the day, and the time for something of today', () => {
    let earlier = Temporal.Instant.from('2026-11-26T18:20:00Z')
    let today = Temporal.Instant.from('2026-12-01T13:02:00Z')

    assert.equal(sinceText(earlier, NOW), 'od 26. listopadu')
    assert.equal(shortSinceText(earlier, NOW), 'od 26. 11.')
    assert.equal(sinceText(today, NOW), 'dnes od 14:02')
    assert.equal(shortSinceText(today, NOW), 'dnes od 14:02')
  })

  it('goes by the day in Prague and adds another year', () => {
    let lateEvening = Temporal.Instant.from('2026-11-30T23:30:00Z')
    let lastYear = Temporal.Instant.from('2025-11-26T18:20:00Z')

    assert.equal(sinceText(lateEvening, NOW), 'dnes od 0:30')
    assert.equal(sinceText(lastYear, NOW), 'od 26. listopadu 2025')
    assert.equal(shortSinceText(lastYear, NOW), 'od 26. 11. 2025')
  })
})
