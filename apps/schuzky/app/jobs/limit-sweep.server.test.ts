import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { LINK_ADDRESS_LIMIT, LINK_CLIENT_LIMIT } from '../actions/meetings/request-link.ts'
import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { createLimitStore } from '../data/limits.server.ts'
import {
  CONFIRMATION_ADDRESS_LIMIT,
  CONFIRMATION_CLIENT_LIMIT,
} from '../data/pending-votes.server.ts'
import { LONGEST_WINDOW, sweepLimits } from './limit-sweep.server.ts'

const AT = Temporal.Instant.from('2026-12-14T09:00:00Z')

describe('the hourly sweep of the limits', () => {
  it('keeps a row for as long as any limit counts it', () => {
    for (let { window } of [
      LINK_ADDRESS_LIMIT,
      LINK_CLIENT_LIMIT,
      CONFIRMATION_ADDRESS_LIMIT,
      CONFIRMATION_CLIENT_LIMIT,
    ]) {
      assert.ok(Temporal.Duration.compare(window, LONGEST_WINDOW) <= 0)
    }
  })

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
