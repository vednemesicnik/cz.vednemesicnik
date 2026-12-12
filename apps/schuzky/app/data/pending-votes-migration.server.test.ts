import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'

/**
 * `20261212120000_pending_votes` rebuilds `notices`, which `invitees` and `meetings` are referred
 * to from, and makes `limit_events` again. A database from before it keeps every notice and every
 * reference, and a confirmation is the one notice without an invitee.
 */

const BEFORE = '20261211130000_open_links'
const PENDING = '20261212120000_pending_votes'
const AT = '2026-12-11T09:00:00.000Z'

async function seededBeforePending() {
  let opened = openDatabase(':memory:')
  let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
  await opened.database.migrate(migrations, { to: BEFORE })
  let db = opened.database
  await db.exec(sql`INSERT INTO meetings (key, organiser_email, title, description, place,
      duration_minutes, has_meet, are_votes_visible, deadline, state, created_at, submission_key)
    VALUES ('m1', 'jakub.novak@vednemesicnik.test', 'Redakční rada · prosinec', '', '', 90, 0,
      1, '2026-12-20', 'voting', ${AT}, 'form-1')`)
  await db.exec(sql`INSERT INTO people (email, name, kind)
    VALUES ('ondra.cerny@external.test', NULL, 'guest')`)
  await db.exec(sql`INSERT INTO invitees (id, meeting_key, email)
    VALUES (1, 'm1', 'ondra.cerny@external.test')`)
  await db.exec(sql`INSERT INTO notices (id, meeting_key, invitee_id, organiser_email, kind,
      status, created_at)
    VALUES (1, 'm1', 1, 'jakub.novak@vednemesicnik.test', 'invitation', 'sent', ${AT})`)
  await db.exec(sql`INSERT INTO open_links (id, meeting_key, key, created_at)
    VALUES (1, 'm1', ${'k'.repeat(43)}, ${AT})`)
  await db.exec(sql`INSERT INTO limit_events (kind, key, at) VALUES ('link-client', 'abc', ${AT})`)
  return { db, migrations, opened }
}

async function count(db: Awaited<ReturnType<typeof seededBeforePending>>['db'], table: string) {
  let result = await db.exec({ text: `SELECT count(*) AS count FROM ${table}`, values: [] })
  return Number(result.rows?.[0]?.['count'])
}

describe('the pending votes migration', () => {
  it('keeps every notice and reference through the rebuilt table', async () => {
    let { db, migrations, opened } = await seededBeforePending()
    try {
      await db.migrate(migrations, { to: PENDING })

      let notices = await db.exec(sql`SELECT id, invitee_id, kind FROM notices`)
      assert.deepEqual(notices.rows, [{ id: 1, invitee_id: 1, kind: 'invitation' }])
      assert.equal(await count(db, 'limit_events'), 0)
      let broken = await db.exec(sql`PRAGMA foreign_key_check`)
      assert.deepEqual(broken.rows, [])
      let integrity = await db.exec(sql`PRAGMA integrity_check`)
      assert.deepEqual(integrity.rows, [{ integrity_check: 'ok' }])
      let keys = await db.exec(sql`PRAGMA foreign_keys`)
      assert.deepEqual(keys.rows, [{ foreign_keys: 1 }])

      /* A removed invitee still takes their notices with them. */
      await db.exec(sql`DELETE FROM invitees WHERE id = 1`)
      assert.equal(await count(db, 'notices'), 0)
    } finally {
      await opened.close()
    }
  })

  it('takes a confirmation without an invitee, and no other kind without one', async () => {
    let { db, migrations, opened } = await seededBeforePending()
    try {
      await db.migrate(migrations, { to: PENDING })
      await db.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status,
          created_at)
        VALUES ('m1', 'jakub.novak@vednemesicnik.test', 'vote-confirmation', 'pending', ${AT})`)
      await assert.rejects(
        db.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status, created_at)
          VALUES ('m1', 'jakub.novak@vednemesicnik.test', 'link-again', 'pending', ${AT})`),
      )
      await db.exec(
        sql`INSERT INTO limit_events (kind, key, at) VALUES ('open-client', 'a', ${AT})`,
      )
      await db.exec(sql`INSERT INTO pending_votes (open_link_id, email, name, choices, token_hash,
          created_at)
        VALUES (1, 'klara.benesova@external.test', 'Klára', '{}', 'hash', ${AT})`)
      /* A pending vote goes with its open link. */
      await db.exec(sql`DELETE FROM open_links WHERE id = 1`)
      assert.equal(await count(db, 'pending_votes'), 0)
    } finally {
      await opened.close()
    }
  })

  it('rolls back to the notices before it, dropping the confirmations and keeping the rest', async () => {
    let { db, migrations, opened } = await seededBeforePending()
    try {
      await db.migrate(migrations, { to: PENDING })
      await db.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status,
          created_at)
        VALUES ('m1', 'jakub.novak@vednemesicnik.test', 'vote-confirmation', 'sent', ${AT})`)

      await db.migrate(migrations, { direction: 'down', step: 1 })

      let notices = await db.exec(sql`SELECT id, kind FROM notices`)
      assert.deepEqual(notices.rows, [{ id: 1, kind: 'invitation' }])
      let broken = await db.exec(sql`PRAGMA foreign_key_check`)
      assert.deepEqual(broken.rows, [])
      let tables = await db.exec(sql`SELECT name FROM sqlite_master WHERE name = 'pending_votes'`)
      assert.deepEqual(tables.rows, [])
      await assert.rejects(
        db.exec(sql`INSERT INTO limit_events (kind, key, at) VALUES ('open-client', 'a', ${AT})`),
      )
    } finally {
      await opened.close()
    }
  })
})
