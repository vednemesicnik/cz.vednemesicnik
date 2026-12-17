import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { sweepDecided } from './retention.server.ts'

describe('the nightly retention', () => {
  it('deletes what was decided six calendar months ago and keeps the rest', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      for (let [token, doneAt, declinedAt] of [
        ['done-old', '2026-06-01T07:59:00.000Z', null],
        ['declined-old', null, '2026-05-31T12:00:00.000Z'],
        ['done-fresh', '2026-06-01T08:01:00.000Z', null],
        ['declined-fresh', null, '2026-11-01T08:00:00.000Z'],
        ['waiting', null, null],
      ]) {
        await database.exec(
          sql`INSERT INTO requests
                (id, first_name, last_name, contact_email, kind, form_token_hash, created_at,
                 verified_at, done_at, declined_at)
              VALUES (${newRowId()}, 'Petr', 'Malý', ${`${token}@external.test`}, 'member', ${token},
                ${'2026-05-01T08:00:00.000Z'}, ${'2026-05-01T08:05:00.000Z'}, ${doneAt}, ${declinedAt})`,
        )
      }

      let deleted = await sweepDecided(database, Temporal.Instant.from('2026-12-01T08:00:00Z'))

      assert.equal(deleted, 2)
      let left = await database.exec(sql`SELECT form_token_hash FROM requests ORDER BY rowid`)
      assert.deepEqual(
        (left.rows ?? []).map((row) => row['form_token_hash']),
        ['done-fresh', 'declined-fresh', 'waiting'],
      )
    } finally {
      await opened.close()
    }
  })
})
