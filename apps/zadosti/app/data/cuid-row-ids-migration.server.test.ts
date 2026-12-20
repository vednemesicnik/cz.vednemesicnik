import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { type Database, sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { decisionIdempotencyKey } from '../mail/decision-email.server.ts'
import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'
import { createRequestStore } from './requests.server.ts'

/**
 * `20261221120000_cuid_row_ids` rebuilds every table that has a row ID or refers to one, with
 * the counted integers turned into CUIDs and each old ID kept as the row's `rowid`. A database
 * from before it keeps every row, every reference, the order its rows were written in, and the
 * key of a decision e-mail that may have gone before it.
 */

const BEFORE = '20261206120000_form_keys_and_outcomes'
const CUIDS = '20261221120000_cuid_row_ids'
const AT = '2026-12-10T09:00:00.000Z'
const LATER = '2026-12-11T09:00:00.000Z'
const EXPIRES = '2026-12-10T09:15:00.000Z'

const COUNTED = ['administrators', 'codes', 'limit_events', 'request_events', 'requests']

const EVERY_TABLE = [...COUNTED, 'request_outcomes', 'sessions']

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT r.contact_email, a.email FROM requests r LEFT JOIN administrators a
     ON a.id = r.decided_by ORDER BY r.contact_email`,
  `SELECT r.contact_email, c.code_hash FROM codes c JOIN requests r ON r.id = c.request_id
     ORDER BY c.code_hash`,
  `SELECT r.contact_email, e.kind, e.mail, a.email FROM request_events e
     JOIN requests r ON r.id = e.request_id LEFT JOIN administrators a ON a.id = e.administrator_id
     ORDER BY r.contact_email, e.at, e.kind`,
]

/* The old IDs, which the rows keep as their `rowid` and get back on the rollback. */
const OLD_IDS = {
  administrators: [1, 2],
  codes: [3, 5, 9],
  limit_events: [4, 7],
  request_events: [2, 6, 8],
  requests: [2, 3, 7, 11],
}

async function rows(db: Database, text: string) {
  let result = await db.exec({ text, values: [] })
  return (result.rows ?? []).map((row) => ({ ...row }))
}

async function counts(db: Database) {
  let found: Record<string, number> = {}
  for (let table of EVERY_TABLE) {
    let [row] = await rows(db, `SELECT count(*) AS count FROM ${table}`)
    found[table] = Number(row?.['count'])
  }
  return found
}

async function references(db: Database) {
  let found = []
  for (let query of REFERENCES) found.push(await rows(db, query))
  return found
}

/*
 * A row in every table: an administrator replaced by another, requests in every state (one
 * declined whose e-mail never went), two codes of one request, a decision of each kind and a
 * failed e-mail, two limit events, an outcome and a session. IDs leave gaps, as deleted rows do.
 */
async function seededBeforeCuids() {
  let opened = openDatabase(':memory:')
  let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
  await opened.database.migrate(migrations, { to: BEFORE })
  let db = opened.database
  await db.exec(sql`INSERT INTO administrators (id, email, display_name, added_at, removed_at)
    VALUES (1, 'tomas.dvorak@vednemesicnik.test', 'Tomáš Dvořák', ${AT}, ${LATER})`)
  await db.exec(sql`INSERT INTO administrators (id, email, display_name, added_at)
    VALUES (2, 'marie.horakova@vednemesicnik.test', 'Marie Horáková', ${LATER})`)
  await db.exec(sql`INSERT INTO requests (id, first_name, last_name, contact_email, kind,
      form_token_hash, created_at)
    VALUES (11, 'Eva', 'Svobodová', 'eva.svobodova@external.test', 'member', 'token-eva', ${AT})`)
  await db.exec(sql`INSERT INTO requests (id, first_name, last_name, contact_email, kind,
      proposed_address, created_at, verified_at)
    VALUES (3, 'Petr', 'Malý', 'petr.maly@external.test', 'member',
      'petr.maly@vednemesicnik.test', ${AT}, ${AT})`)
  await db.exec(sql`INSERT INTO requests (id, first_name, last_name, contact_email, kind,
      created_at, verified_at, done_at, decided_by, decision_mailed_at)
    VALUES (2, 'Jana', 'Nováková', 'jana.novakova@external.test', 'editor_in_chief', ${AT},
      ${AT}, ${AT}, 1, ${AT})`)
  await db.exec(sql`INSERT INTO requests (id, first_name, last_name, contact_email, kind,
      created_at, verified_at, declined_at, decline_reason, decided_by)
    VALUES (7, 'Karel', 'Nový', 'karel.novy@external.test', 'member', ${AT}, ${AT}, ${LATER},
      'Neznáme.', 2)`)
  await db.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
    VALUES (3, 11, 'hash-first', ${AT}, ${EXPIRES})`)
  await db.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
    VALUES (9, 11, 'hash-newest', ${AT}, ${EXPIRES})`)
  await db.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, sent_at,
      expires_at, used_at)
    VALUES (5, 3, 'hash-petr', ${AT}, ${AT}, ${EXPIRES}, ${AT})`)
  await db.exec(sql`INSERT INTO request_events (id, request_id, kind, administrator_id, at)
    VALUES (2, 2, 'done', 1, ${AT})`)
  await db.exec(sql`INSERT INTO request_events (id, request_id, kind, administrator_id, at)
    VALUES (6, 7, 'declined', 2, ${LATER})`)
  await db.exec(sql`INSERT INTO request_events (id, request_id, kind, mail, at)
    VALUES (8, 7, 'mail_failed', 'declined', ${LATER})`)
  await db.exec(
    sql`INSERT INTO limit_events (id, kind, key, at) VALUES (4, 'form', 'local', ${AT})`,
  )
  await db.exec(sql`INSERT INTO limit_events (id, kind, key, at)
    VALUES (7, 'code', 'petr.maly@external.test', ${AT})`)
  await db.exec(sql`INSERT INTO request_outcomes (token_hash, contact_email, outcome, since,
      created_at)
    VALUES ('token-lost', 'petr.maly@external.test', 'sent', ${AT}, ${AT})`)
  await db.exec(sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
    VALUES ('session-1', 'marie.horakova@vednemesicnik.test', '{}', ${AT}, ${LATER}, ${AT})`)
  return { db, migrations, opened }
}

describe('the CUID row IDs migration (#1538)', () => {
  it('keeps every row and every reference, with a CUID for every counted ID', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let countsBefore = await counts(db)
      let referencesBefore = await references(db)

      await db.migrate(migrations, { to: CUIDS })

      assert.deepEqual(await counts(db), countsBefore)
      assert.deepEqual(await references(db), referencesBefore)
      for (let table of COUNTED) {
        for (let row of await rows(db, `SELECT id FROM ${table}`)) {
          assert.ok(isRowId(row['id']), `${table}: ${String(row['id'])}`)
        }
      }
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
      assert.deepEqual(await rows(db, 'PRAGMA foreign_keys'), [{ foreign_keys: 1 }])
    } finally {
      await opened.close()
    }
  })

  it('keeps each old ID as the rowid, so the order of writing and the newest code stand', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      await db.migrate(migrations, { to: CUIDS })

      for (let [table, ids] of Object.entries(OLD_IDS)) {
        let found = await rows(db, `SELECT rowid FROM ${table} ORDER BY rowid`)
        assert.deepEqual(
          found.map((row) => Number(row['rowid'])),
          ids,
          table,
        )
      }
      let [eva] = await rows(db, `SELECT id FROM requests WHERE first_name = 'Eva'`)
      let newest = await createRequestStore(db).currentCode(String(eva?.['id']))
      let [code] = await rows(db, `SELECT id FROM codes WHERE code_hash = 'hash-newest'`)
      assert.equal(newest?.id, code?.['id'])
    } finally {
      await opened.close()
    }
  })

  it('keeps the key of a decision e-mail that may have gone before it', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let keyBefore = 'zadosti-declined:7:2026-12-11T09:00:00.000Z'

      /* Through every later migration too, since the store reads today's schema. */
      await db.migrate(migrations)

      let [karel] = await rows(db, `SELECT id FROM requests WHERE first_name = 'Karel'`)
      let found = await createRequestStore(db).findVerified(String(karel?.['id']))
      assert.ok(found?.decision)
      assert.equal(
        decisionIdempotencyKey({ decision: found.decision, rowid: found.rowid }),
        keyBefore,
      )
    } finally {
      await opened.close()
    }
  })

  it('refuses a row without an ID, and still deletes a request’s codes and history with it', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      await db.migrate(migrations, { to: CUIDS })
      await assert.rejects(
        db.exec(sql`INSERT INTO limit_events (kind, key, at) VALUES ('form', 'local', ${AT})`),
      )

      await db.exec(sql`DELETE FROM requests WHERE first_name IN ('Eva', 'Karel')`)

      assert.deepEqual(await rows(db, 'SELECT code_hash FROM codes'), [{ code_hash: 'hash-petr' }])
      assert.deepEqual(await rows(db, 'SELECT kind FROM request_events'), [{ kind: 'done' }])
    } finally {
      await opened.close()
    }
  })

  it('rolls back to the old integers', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let countsBefore = await counts(db)
      let referencesBefore = await references(db)
      await db.migrate(migrations, { to: CUIDS })

      await db.migrate(migrations, { direction: 'down', step: 1 })

      assert.deepEqual(await counts(db), countsBefore)
      assert.deepEqual(await references(db), referencesBefore)
      for (let [table, ids] of Object.entries(OLD_IDS)) {
        let found = await rows(db, `SELECT id FROM ${table} ORDER BY id`)
        assert.deepEqual(
          found.map((row) => row['id']),
          ids,
          table,
        )
      }
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
    } finally {
      await opened.close()
    }
  })
})
