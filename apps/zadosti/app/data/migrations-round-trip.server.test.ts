import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { roundTripDepartures } from '@vednemesicnik/server-kit/migrations/round-trip.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

describe('the migrations', () => {
  it('each undo themselves', async () => {
    assert.deepEqual(await roundTripDepartures(MIGRATIONS_DIRECTORY), [])
  })
})
