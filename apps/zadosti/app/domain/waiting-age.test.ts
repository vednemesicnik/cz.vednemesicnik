import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { waitingAge } from './waiting-age.ts'

describe('how long a request has waited', () => {
  it('counts the days of the calendar in Prague', () => {
    let since = Temporal.Instant.from('2026-12-08T22:30:00Z')
    for (let [at, age] of [
      ['2026-12-08T22:45:00Z', 'dnes'],
      ['2026-12-08T23:15:00Z', '1 den'],
      ['2026-12-10T10:00:00Z', '2 dny'],
      ['2026-12-12T10:00:00Z', '4 dny'],
      ['2026-12-13T10:00:00Z', '5 dní'],
    ] as const) {
      assert.equal(waitingAge(since, Temporal.Instant.from(at)), age, at)
    }
  })
})
