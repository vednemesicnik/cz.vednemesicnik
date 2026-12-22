import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/** `20261222150000_roster_dismissal_reasons`: an address may have a dismissal and an erasure. */

const MIGRATION = '20261222150000_roster_dismissal_reasons'
const EARLIER = '2026-12-01T09:00:00.000Z'
const LATER = '2026-12-05T09:00:00.000Z'

const ROWS = 'SELECT id, reason, dismissed_at FROM roster_dismissals ORDER BY rowid'

const SEED = {
  roster_dismissals: [
    {
      contribution: 'article',
      dismissed_at: EARLIER,
      email: 'anna.vesela@external.test',
      id: 'dismissal',
    },
  ],
}

describe('the migration for the reason of a dismissal (#1680)', () => {
  it('keeps every row as a dismissal and lets an erasure stand beside it', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, holds, rows, up }) => {
      await up()
      let dismissal = { dismissed_at: EARLIER, id: 'dismissal', reason: 'dismissal' }
      assert.deepEqual(await rows(ROWS), [dismissal])

      let insert = (id: string, reason: string) =>
        database.exec(sql`INSERT INTO roster_dismissals
            (id, email, contribution, reason, dismissed_at)
          VALUES (${id}, 'anna.vesela@external.test', 'article', ${reason}, ${LATER})`)
      await assert.rejects(() => insert('second', 'dismissal'))
      await insert('erasure', 'erasure')
      assert.deepEqual(await rows(ROWS), [
        dismissal,
        { dismissed_at: LATER, id: 'erasure', reason: 'erasure' },
      ])
      await holds()
    }))

  it('goes back to one row for an address and a kind, the later one', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, down, rows, up }) => {
      await up()
      await database.exec(sql`INSERT INTO roster_dismissals
          (id, email, contribution, reason, dismissed_at)
        VALUES ('erasure', 'anna.vesela@external.test', 'article', 'erasure', ${LATER}),
          ('artworks', 'anna.vesela@external.test', 'artworks', 'erasure', ${EARLIER})`)
      await down()
      assert.deepEqual(await rows('SELECT id FROM roster_dismissals ORDER BY rowid'), [
        { id: 'erasure' },
        { id: 'artworks' },
      ])
    }))
})
