import * as assert from '../assert.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { openDatabase } from '../database.server.ts'
import { sweepExpiredSessions } from './session-sweep.server.ts'

describe('the sweep of expired sessions', () => {
  it('deletes the sessions whose seven days are over and keeps the rest', async () => {
    let opened = openDatabase(':memory:')
    try {
      await opened.database.exec(sql`CREATE TABLE sessions (
        id TEXT PRIMARY KEY, email TEXT, data TEXT NOT NULL,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
      ) STRICT`)
      for (let [id, expiresAt] of [
        ['gone', '2026-12-01T07:59:59.999Z'],
        ['at-the-edge', '2026-12-01T08:00:00.000Z'],
        ['kept', '2026-12-01T08:00:00.001Z'],
      ]) {
        await opened.database.exec(
          sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
              VALUES (${id}, NULL, '{}', '2026-11-24T08:00:00.000Z', ${expiresAt}, '2026-11-24T08:00:00.000Z')`,
        )
      }

      let deleted = await sweepExpiredSessions(
        opened.database,
        Temporal.Instant.from('2026-12-01T08:00:00.000Z'),
      )

      let rows = await opened.database.exec(sql`SELECT id FROM sessions`)
      assert.equal(deleted, 2)
      assert.deepEqual(
        (rows.rows ?? []).map((row) => row['id']),
        ['kept'],
      )
    } finally {
      await opened.close()
    }
  })
})
