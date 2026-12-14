import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { createLimitStore } from '../data/limits.server.ts'
import { sweepLimits } from './limit-sweep.server.ts'

const AT = Temporal.Instant.from('2026-12-14T09:00:00Z')

describe('the hourly sweep of the limits', () => {
  it('deletes what no limit counts any more', async () => {
    let opened = openDatabase(':memory:')
    try {
      await migrateDatabase(opened.database)
      let limits = createLimitStore(opened.database)
      let anyNumber = { cap: 9, window: Temporal.Duration.from({ hours: 1 }) }
      for (let minutes of [90, 61, 59]) {
        await limits.reserve('link-client', 'abc', anyNumber, AT.subtract({ minutes }))
      }
      assert.equal(await sweepLimits(opened.database, AT), 2)
      assert.equal(await sweepLimits(opened.database, AT), 0)
    } finally {
      await opened.close()
    }
  })
})
