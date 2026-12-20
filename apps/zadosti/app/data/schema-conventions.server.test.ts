import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { schemaDepartures } from '@vednemesicnik/server-kit/schema-conventions.server.ts'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from './database.server.ts'

describe('the schema', () => {
  it('keeps the conventions every Remix app shares', async () => {
    let { close, database } = openDatabase(':memory:')
    try {
      await migrateDatabase(database)
      assert.deepEqual(await schemaDepartures(database), [])
    } finally {
      await close()
    }
  })
})
