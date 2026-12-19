import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { combine, summarize } from './waiting-summary.ts'

const EARLY = Temporal.Instant.from('2026-11-20T08:00:00Z')
const LATE = Temporal.Instant.from('2026-11-21T08:00:00Z')

describe('a waiting summary', () => {
  it('counts every thing and keeps the earliest known time', () => {
    assert.deepEqual(summarize([LATE, null, EARLY]), { count: 3, oldestAt: EARLY })
    assert.deepEqual(summarize([null]), { count: 1, oldestAt: null })
    assert.deepEqual(summarize([]), { count: 0, oldestAt: null })
  })

  it('adds two queues and keeps the older of their oldest', () => {
    assert.deepEqual(combine({ count: 2, oldestAt: LATE }, { count: 1, oldestAt: EARLY }), {
      count: 3,
      oldestAt: EARLY,
    })
    assert.deepEqual(combine({ count: 0, oldestAt: null }, { count: 2, oldestAt: LATE }), {
      count: 2,
      oldestAt: LATE,
    })
  })
})
