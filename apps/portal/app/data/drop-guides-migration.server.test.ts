import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/** `20261221120000_drop_guides` takes the guides' tables away and its rollback brings them back. */

const DROP = '20261221120000_drop_guides'

const GUIDE_TABLES = `SELECT name FROM sqlite_schema
  WHERE type = 'table' AND name LIKE 'guide%' ORDER BY name`

describe('the migration that drops the guides', () => {
  it('leaves no guide table, and its rollback makes both again, empty', async () => {
    await tryMigration(MIGRATIONS_DIRECTORY, DROP, {}, async (trial) => {
      await trial.up()
      assert.deepEqual(await trial.rows(GUIDE_TABLES), [])

      await trial.down()
      assert.deepEqual(await trial.rows(GUIDE_TABLES), [
        { name: 'guide_events' },
        { name: 'guides' },
      ])
      assert.deepEqual(await trial.counts(['guide_events', 'guides']), {
        guide_events: 0,
        guides: 0,
      })
    })
  })
})
