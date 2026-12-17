import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { type Database, sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'

/**
 * `20261220120000_cuid_row_ids` rebuilds every table that has a row ID or refers to one, with
 * the counted integers turned into CUIDs. A database from before it keeps every row, every
 * reference and the order its rows were written in.
 */

const BEFORE = '20261219120000_guides'
const CUIDS = '20261220120000_cuid_row_ids'
const AT = '2026-12-17T09:00:00.000Z'
const LATER = '2026-12-18T09:00:00.000Z'

const COUNTED = ['administrators', 'guide_events', 'guides', 'links', 'sections']

const EVERY_TABLE = [...COUNTED, 'people', 'sessions']

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT l.label, s.name FROM links l LEFT JOIN sections s ON s.id = l.section_id
     ORDER BY l.label`,
  `SELECT g.key, s.name FROM guides g LEFT JOIN sections s ON s.id = g.section_id ORDER BY g.key`,
  `SELECT g.key, e.kind, e.at FROM guide_events e JOIN guides g ON g.id = e.guide_id
     ORDER BY g.key, e.at, e.kind`,
]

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
 * A row in every table, the sections' positions running against their IDs, so the order of
 * writing (their IDs) differs from the order on the page.
 */
async function seededBeforeCuids() {
  let opened = openDatabase(':memory:')
  let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
  await opened.database.migrate(migrations, { to: BEFORE })
  let db = opened.database
  await db.exec(sql`INSERT INTO people (email, display_name, last_seen_at)
    VALUES ('marie.horakova@vednemesicnik.test', 'Marie Horáková', ${AT})`)
  await db.exec(sql`INSERT INTO administrators (id, email, added_by, added_at)
    VALUES (1, 'marie.horakova@vednemesicnik.test', NULL, ${AT})`)
  await db.exec(sql`INSERT INTO administrators (id, email, added_by, added_at)
    VALUES (2, 'tomas.dvorak@vednemesicnik.test', 'marie.horakova@vednemesicnik.test', ${LATER})`)
  await db.exec(sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
    VALUES ('session-1', 'marie.horakova@vednemesicnik.test', '{}', ${AT}, ${LATER}, ${AT})`)
  await db.exec(sql`INSERT INTO sections (id, name, group_email, position, keeps_content,
      created_at)
    VALUES (2, 'Šéfredaktorstvo', 'sefredaktorstvo@vednemesicnik.test', 1, 1, ${AT})`)
  await db.exec(sql`INSERT INTO sections (id, name, group_email, position, keeps_content,
      created_at)
    VALUES (1, 'Všichni', 'vsichni@vednemesicnik.test', 2, 0, ${AT})`)
  await db.exec(sql`INSERT INTO links (id, section_id, label, url, position, updated_by,
      updated_at)
    VALUES (1, 2, 'Plán vydání', 'https://docs.external.test/plan', 1,
      'marie.horakova@vednemesicnik.test', ${AT})`)
  await db.exec(sql`INSERT INTO links (id, section_id, label, url, position, updated_by,
      updated_at, removed_at)
    VALUES (2, 1, 'Starý formulář', 'https://forms.external.test/old', 1,
      'marie.horakova@vednemesicnik.test', ${AT}, ${LATER})`)
  await db.exec(sql`INSERT INTO links (id, section_id, label, url, position, updated_by,
      updated_at)
    VALUES (3, NULL, 'Web', 'https://www.external.test', 1,
      'marie.horakova@vednemesicnik.test', ${AT})`)
  await db.exec(sql`INSERT INTO guides (id, key, title, body, section_id, created_at, updated_by,
      updated_at)
    VALUES (1, 'k1Gd5vN8rX2q', 'Jak psát článek', '# Jak psát článek', 2, ${AT},
      'marie.horakova@vednemesicnik.test', ${AT})`)
  await db.exec(sql`INSERT INTO guides (id, key, title, body, section_id, created_at, updated_by,
      updated_at)
    VALUES (2, 'p7Hs3mW9tB4c', 'Pro autory', 'Text pro autory.', NULL, ${AT},
      'marie.horakova@vednemesicnik.test', ${AT})`)
  await db.exec(sql`INSERT INTO guide_events (id, guide_id, kind, actor_email, at)
    VALUES (1, 1, 'created', 'marie.horakova@vednemesicnik.test', ${AT})`)
  await db.exec(sql`INSERT INTO guide_events (id, guide_id, kind, actor_email, at)
    VALUES (2, 1, 'edited', 'marie.horakova@vednemesicnik.test', ${LATER})`)
  await db.exec(sql`INSERT INTO guide_events (id, guide_id, kind, actor_email, at)
    VALUES (3, 2, 'created', 'marie.horakova@vednemesicnik.test', ${AT})`)
  return { db, migrations, opened }
}

describe('the CUID row IDs migration (#1537)', () => {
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

  it('keeps the order the rows were written in for ORDER BY rowid', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let before = await rows(db, 'SELECT name FROM sections ORDER BY id')
      await db.migrate(migrations, { to: CUIDS })
      assert.deepEqual(await rows(db, 'SELECT name FROM sections ORDER BY rowid'), before)
    } finally {
      await opened.close()
    }
  })

  it('refuses a row without an ID, and still deletes a guide’s events with it', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      await db.migrate(migrations, { to: CUIDS })
      await assert.rejects(
        db.exec(sql`INSERT INTO administrators (email, added_at)
          VALUES ('eva.mala@vednemesicnik.test', ${AT})`),
      )

      await db.exec(sql`DELETE FROM guides WHERE key = 'k1Gd5vN8rX2q'`)

      assert.deepEqual(await rows(db, 'SELECT kind FROM guide_events'), [{ kind: 'created' }])
    } finally {
      await opened.close()
    }
  })

  it('rolls back to counted integers in the order the rows were written', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let countsBefore = await counts(db)
      let referencesBefore = await references(db)
      let orderBefore = await rows(db, 'SELECT name FROM sections ORDER BY id')
      await db.migrate(migrations, { to: CUIDS })

      await db.migrate(migrations, { direction: 'down', step: 1 })

      assert.deepEqual(await counts(db), countsBefore)
      assert.deepEqual(await references(db), referencesBefore)
      assert.deepEqual(await rows(db, 'SELECT name FROM sections ORDER BY id'), orderBefore)
      for (let row of await rows(db, 'SELECT id FROM links')) {
        assert.equal(typeof row['id'], 'number')
      }
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
    } finally {
      await opened.close()
    }
  })
})
