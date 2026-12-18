import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { type Database } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'

/** `20261221120000_drop_guides` takes the guides' tables away and its rollback brings them back. */

const DROP = '20261221120000_drop_guides'

async function tables(db: Database): Promise<string[]> {
  let result = await db.exec({
    text: "SELECT name FROM sqlite_schema WHERE type = 'table' AND name LIKE 'guide%' ORDER BY name",
    values: [],
  })
  return (result.rows ?? []).map((row) => String(row['name']))
}

describe('the migration that drops the guides', () => {
  it('leaves no guide table, and its rollback makes both again, empty', async () => {
    let opened = openDatabase(':memory:')
    try {
      let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
      await opened.database.migrate(migrations, { to: DROP })
      assert.deepEqual(await tables(opened.database), [])

      await opened.database.migrate(migrations, { direction: 'down', step: 1 })
      assert.deepEqual(await tables(opened.database), ['guide_events', 'guides'])
    } finally {
      await opened.close()
    }
  })
})
