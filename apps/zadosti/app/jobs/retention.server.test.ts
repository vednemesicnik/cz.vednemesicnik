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
                (id, kind, first_name, last_name, contact_email, account_role, form_token_hash,
                 created_at, verified_at, done_at, declined_at)
              VALUES (${newRowId()}, 'account', 'Petr', 'Malý', ${`${token}@external.test`},
                'member', ${token},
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

  it('deletes the people nothing names any more, after their decisions went', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      let at = '2026-05-01T08:00:00.000Z'
      for (let [id, email] of [
        ['cpersonold00000000000000', 'stara@vednemesicnik.test'],
        ['cpersonfresh000000000000', 'cerstva@vednemesicnik.test'],
        ['cpersongroup000000000000', 'skupina@vednemesicnik.test'],
        ['cpersonsession0000000000', 'prihlasena@vednemesicnik.test'],
      ]) {
        await database.exec(
          sql`INSERT INTO people (id, email, first_seen_at) VALUES (${id}, ${email}, ${at})`,
        )
      }
      for (let [decidedBy, doneAt] of [
        ['cpersonold00000000000000', '2026-05-01T08:00:00.000Z'],
        ['cpersonfresh000000000000', '2026-11-01T08:00:00.000Z'],
      ]) {
        await database.exec(
          sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email, account_role,
                created_at, verified_at, done_at, decided_by)
              VALUES (${newRowId()}, 'account', 'Petr', 'Malý', 'petr.maly@external.test',
                'member', ${at}, ${at}, ${doneAt}, ${decidedBy})`,
        )
      }
      await database.exec(
        sql`INSERT INTO group_changes (id, kind, old_group, new_group, person_id, at)
            VALUES (${newRowId()}, 'account', NULL, 'spravci@vednemesicnik.test',
              'cpersongroup000000000000', ${at})`,
      )
      await database.exec(
        sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
            VALUES ('session', 'prihlasena@vednemesicnik.test', '{}', ${at}, ${at}, ${at})`,
      )
      // A session nobody is signed into has no address, and must not keep everybody.
      await database.exec(
        sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
            VALUES ('anonymous', NULL, '{}', ${at}, ${at}, ${at})`,
      )

      await sweepDecided(database, Temporal.Instant.from('2026-12-01T08:00:00Z'))

      let left = await database.exec(sql`SELECT email FROM people ORDER BY rowid`)
      assert.deepEqual(
        (left.rows ?? []).map((row) => row['email']),
        [
          'cerstva@vednemesicnik.test',
          'skupina@vednemesicnik.test',
          'prihlasena@vednemesicnik.test',
        ],
      )
    } finally {
      await opened.close()
    }
  })
})
