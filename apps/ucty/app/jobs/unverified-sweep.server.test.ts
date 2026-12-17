import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { sweepUnverified } from './unverified-sweep.server.ts'

describe('the hourly sweep', () => {
  it('deletes what is older than 24 hours and keeps the rest', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      for (let [token, createdAt, verifiedAt] of [
        ['old', '2026-11-30T07:59:00.000Z', null],
        ['fresh', '2026-11-30T08:01:00.000Z', null],
        ['waiting', '2026-11-20T08:00:00.000Z', '2026-11-20T08:05:00.000Z'],
      ]) {
        await database.exec(
          sql`INSERT INTO requests
                (id, first_name, last_name, contact_email, kind, form_token_hash, created_at,
                 verified_at)
              VALUES (${newRowId()}, 'Petr', 'Malý', ${`${token}@external.test`}, 'member', ${token}, ${createdAt}, ${verifiedAt})`,
        )
      }
      await database.exec(
        sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
            SELECT 'c' || substr(lower(hex(randomblob(12))), 1, 23), id, 'hash', created_at,
              created_at
            FROM requests`,
      )
      for (let at of ['2026-11-30T07:00:00.000Z', '2026-11-30T09:00:00.000Z']) {
        await database.exec(
          sql`INSERT INTO limit_events (id, kind, key, at)
            VALUES (${newRowId()}, 'form', 'local', ${at})`,
        )
      }
      // An outcome is kept for an hour, not for 24.
      for (let [token, at] of [
        ['lost-earlier', '2026-12-01T06:59:00.000Z'],
        ['lost-now', '2026-12-01T07:01:00.000Z'],
      ]) {
        await database.exec(
          sql`INSERT INTO request_outcomes
                (token_hash, contact_email, outcome, since, source, created_at)
              VALUES (${token}, 'petr.maly@external.test', 'sent', ${at}, NULL, ${at})`,
        )
      }

      let deleted = await sweepUnverified(database, Temporal.Instant.from('2026-12-01T08:00:00Z'))

      assert.deepEqual(deleted, { events: 1, outcomes: 1, requests: 1 })
      let outcomes = await database.exec(sql`SELECT token_hash FROM request_outcomes`)
      assert.deepEqual(
        (outcomes.rows ?? []).map((row) => row['token_hash']),
        ['lost-now'],
      )
      let left = await database.exec(sql`SELECT form_token_hash FROM requests ORDER BY rowid`)
      assert.deepEqual(
        (left.rows ?? []).map((row) => row['form_token_hash']),
        ['fresh', 'waiting'],
      )
      let codes = await database.exec(sql`SELECT count(*) AS n FROM codes`)
      assert.equal(Number(codes.rows?.[0]?.['n']), 2)
    } finally {
      await opened.close()
    }
  })
})
