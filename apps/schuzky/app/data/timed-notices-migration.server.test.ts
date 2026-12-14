import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'

/**
 * `20261220120000_timed_notices` rebuilds `notices`: a database from before it keeps every notice,
 * and an id is never given again, since an e-mail's idempotency key is made of it.
 */

const BEFORE = '20261219120000_job_runs'
const TIMED = '20261220120000_timed_notices'
const AT = '2026-12-11T09:00:00.000Z'
const ORGANISER = 'jakub.novak@vednemesicnik.test'

describe('the timed notices migration', () => {
  it('keeps the notices, takes the new kinds and never reuses an id', async () => {
    let opened = openDatabase(':memory:')
    let db = opened.database
    let write = async (kind: string) => {
      let written = await db.exec(sql`INSERT INTO notices (meeting_key, invitee_id,
          organiser_email, kind, status, created_at)
        VALUES ('m1', 1, ${ORGANISER}, ${kind}, 'pending', ${AT}) RETURNING id`)
      return Number(written.rows?.[0]?.['id'])
    }
    try {
      let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
      await db.migrate(migrations, { to: BEFORE })
      await db.exec(sql`INSERT INTO meetings (key, organiser_email, title, description, place,
          duration_minutes, has_meet, are_votes_visible, deadline, state, created_at,
          submission_key)
        VALUES ('m1', ${ORGANISER}, 'Redakční rada · prosinec', '', '', 90, 0, 1, '2026-12-20',
          'voting', ${AT}, 'form-1')`)
      await db.exec(
        sql`INSERT INTO people (email, name, kind) VALUES (${ORGANISER}, NULL, 'domain')`,
      )
      await db.exec(
        sql`INSERT INTO invitees (id, meeting_key, email) VALUES (1, 'm1', ${ORGANISER})`,
      )
      let kept = await write('reminder')

      await db.migrate(migrations, { to: TIMED })
      let notices = await db.exec(sql`SELECT id, kind FROM notices`)
      assert.deepEqual(notices.rows, [{ id: kept, kind: 'reminder' }])
      assert.deepEqual((await db.exec(sql`PRAGMA foreign_key_check`)).rows, [])
      assert.deepEqual((await db.exec(sql`PRAGMA foreign_keys`)).rows, [{ foreign_keys: 1 }])

      let last = await write('pick-date')
      await db.exec(sql`DELETE FROM notices`)
      assert.equal(await write('cancellation-warning'), last + 1)

      await db.migrate(migrations, { direction: 'down', to: BEFORE })
      assert.deepEqual((await db.exec(sql`SELECT id FROM notices`)).rows, [])
    } finally {
      await opened.close()
    }
  })
})
