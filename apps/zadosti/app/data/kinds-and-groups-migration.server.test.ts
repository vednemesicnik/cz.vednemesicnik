import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { type Database, sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'

/**
 * `20261222120000_kinds_and_groups` gives every request a kind of request, moves _member_ or
 * _editor-in-chief_ to `account_role`, and makes the people who decided rows of `people`, which
 * `administrators` no longer is referred to by. A database from before it keeps every request,
 * every decision's author, the order of writing, and rolls back.
 */

const BEFORE = '20261221120000_cuid_row_ids'
const KINDS = '20261222120000_kinds_and_groups'
const AT = '2026-12-10T09:00:00.000Z'
const LATER = '2026-12-11T09:00:00.000Z'
const EXPIRES = '2026-12-10T09:15:00.000Z'

const MARIE_OLD = 'cmarieold00000000000000a'
const MARIE = 'cmarie000000000000000000'
const TOMAS = 'ctomas000000000000000000'

async function rows(db: Database, text: string) {
  let result = await db.exec({ text, values: [] })
  return (result.rows ?? []).map((row) => ({ ...row }))
}

/* Who decided each request and each event, by address, so the same query reads both schemas. */
async function authorsBefore(db: Database) {
  return [
    await rows(
      db,
      `SELECT r.contact_email, a.email FROM requests r LEFT JOIN administrators a
         ON a.id = r.decided_by ORDER BY r.rowid`,
    ),
    await rows(
      db,
      `SELECT e.kind, a.email FROM request_events e LEFT JOIN administrators a
         ON a.id = e.administrator_id ORDER BY e.rowid`,
    ),
  ]
}

async function authorsAfter(db: Database) {
  return [
    await rows(
      db,
      `SELECT r.contact_email, p.email FROM requests r LEFT JOIN people p ON p.id = r.decided_by
         ORDER BY r.rowid`,
    ),
    await rows(
      db,
      `SELECT e.kind, p.email FROM request_events e LEFT JOIN people p ON p.id = e.person_id
         ORDER BY e.rowid`,
    ),
  ]
}

/*
 * Marie listed twice, the older row removed, as a replaced and re-listed administrator leaves her;
 * Tomáš replaced. Requests decided by each of the three rows, one waiting, one unverified with
 * a code, a failed e-mail, and rowids with gaps.
 */
async function seededBeforeKinds() {
  let opened = openDatabase(':memory:')
  let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
  await opened.database.migrate(migrations, { to: BEFORE })
  let db = opened.database
  await db.exec(sql`INSERT INTO administrators (rowid, id, email, display_name, added_at, removed_at)
    VALUES (1, ${MARIE_OLD}, 'marie.horakova@vednemesicnik.test', NULL, ${AT}, ${AT})`)
  await db.exec(sql`INSERT INTO administrators (rowid, id, email, display_name, added_at, removed_at)
    VALUES (2, ${TOMAS}, 'tomas.dvorak@vednemesicnik.test', 'Tomáš Dvořák', ${AT}, ${LATER})`)
  await db.exec(sql`INSERT INTO administrators (rowid, id, email, display_name, added_at)
    VALUES (3, ${MARIE}, 'marie.horakova@vednemesicnik.test', 'Marie Horáková', ${LATER})`)
  await db.exec(sql`INSERT INTO requests (rowid, id, first_name, last_name, contact_email, kind,
      created_at, verified_at, done_at, decided_by, decision_mailed_at)
    VALUES (2, 'crequestjana000000000000', 'Jana', 'Nováková', 'jana.novakova@external.test',
      'editor_in_chief', ${AT}, ${AT}, ${AT}, ${MARIE_OLD}, ${AT})`)
  await db.exec(sql`INSERT INTO requests (rowid, id, first_name, last_name, contact_email, kind,
      created_at, verified_at, declined_at, decline_reason, decided_by)
    VALUES (5, 'crequestkarel00000000000', 'Karel', 'Nový', 'karel.novy@external.test', 'member',
      ${AT}, ${AT}, ${LATER}, 'Neznáme.', ${TOMAS})`)
  await db.exec(sql`INSERT INTO requests (rowid, id, first_name, last_name, contact_email, kind,
      proposed_address, created_at, verified_at)
    VALUES (7, 'crequestpetr000000000000', 'Petr', 'Malý', 'petr.maly@external.test', 'member',
      'petr.maly@vednemesicnik.test', ${AT}, ${AT})`)
  await db.exec(sql`INSERT INTO requests (rowid, id, first_name, last_name, contact_email, kind,
      form_token_hash, created_at)
    VALUES (9, 'crequesteva0000000000000', 'Eva', 'Svobodová', 'eva.svobodova@external.test',
      'member', 'token-eva', ${AT})`)
  await db.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
    VALUES ('ccodeeva0000000000000000', 'crequesteva0000000000000', 'hash-eva', ${AT}, ${EXPIRES})`)
  await db.exec(sql`INSERT INTO request_events (rowid, id, request_id, kind, administrator_id, at)
    VALUES (3, 'ceventdone00000000000000', 'crequestjana000000000000', 'done', ${MARIE_OLD}, ${AT})`)
  await db.exec(sql`INSERT INTO request_events (rowid, id, request_id, kind, administrator_id, at)
    VALUES (4, 'ceventcorrected000000000', 'crequestpetr000000000000', 'corrected', ${MARIE}, ${AT})`)
  await db.exec(sql`INSERT INTO request_events (rowid, id, request_id, kind, administrator_id, at)
    VALUES (6, 'ceventdeclined0000000000', 'crequestkarel00000000000', 'declined', ${TOMAS},
      ${LATER})`)
  await db.exec(sql`INSERT INTO request_events (rowid, id, request_id, kind, mail, at)
    VALUES (8, 'ceventmail00000000000000', 'crequestkarel00000000000', 'mail_failed', 'declined',
      ${LATER})`)
  return { db, migrations, opened }
}

describe('the kinds and groups migration (#1586)', () => {
  it('makes every request an account request and keeps who decided it', async () => {
    let { db, migrations, opened } = await seededBeforeKinds()
    try {
      let before = await authorsBefore(db)
      let roles = await rows(db, 'SELECT kind FROM requests ORDER BY rowid')

      await db.migrate(migrations, { to: KINDS })

      assert.deepEqual(await authorsAfter(db), before)
      assert.deepEqual(
        await rows(db, 'SELECT rowid, kind, account_role FROM requests ORDER BY rowid'),
        roles.map((row, index) => ({
          account_role: row['kind'],
          kind: 'account',
          rowid: [2, 5, 7, 9][index],
        })),
      )
      assert.deepEqual(
        (await rows(db, 'SELECT rowid FROM request_events ORDER BY rowid')).map((row) =>
          Number(row['rowid']),
        ),
        [3, 4, 6, 8],
      )
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
      assert.deepEqual(await rows(db, 'PRAGMA foreign_keys'), [{ foreign_keys: 1 }])
    } finally {
      await opened.close()
    }
  })

  it('makes one person of each address, under its oldest row’s ID', async () => {
    let { db, migrations, opened } = await seededBeforeKinds()
    try {
      await db.migrate(migrations, { to: KINDS })

      assert.deepEqual(
        await rows(db, 'SELECT id, email, display_name FROM people ORDER BY rowid'),
        [
          {
            display_name: 'Marie Horáková',
            email: 'marie.horakova@vednemesicnik.test',
            id: MARIE_OLD,
          },
          { display_name: 'Tomáš Dvořák', email: 'tomas.dvorak@vednemesicnik.test', id: TOMAS },
        ],
      )
      assert.deepEqual(await rows(db, 'SELECT count(*) AS count FROM administrators'), [
        { count: 3 },
      ])
    } finally {
      await opened.close()
    }
  })

  it('allows one waiting request per kind and address, and needs a role on an account request', async () => {
    let { db, migrations, opened } = await seededBeforeKinds()
    try {
      await db.migrate(migrations, { to: KINDS })

      await db.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
          created_at, verified_at)
        VALUES ('crequestother00000000000', 'other', 'Petr', 'Malý', 'petr.maly@external.test',
          ${AT}, ${AT})`)
      await assert.rejects(
        db.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
            account_role, created_at, verified_at)
          VALUES ('crequestagain00000000000', 'account', 'Petr', 'Malý', 'petr.maly@external.test',
            'member', ${AT}, ${AT})`),
      )
      await assert.rejects(
        db.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
            created_at)
          VALUES ('crequestnorole0000000000', 'account', 'Ida', 'Malá', 'ida.mala@external.test',
            ${AT})`),
      )
    } finally {
      await opened.close()
    }
  })

  it('rolls back, keeping who decided and dropping requests of another kind', async () => {
    let { db, migrations, opened } = await seededBeforeKinds()
    try {
      let before = await authorsBefore(db)
      let requestsBefore = await rows(db, 'SELECT * FROM requests ORDER BY rowid')
      await db.migrate(migrations, { to: KINDS })
      await db.exec(sql`INSERT INTO people (id, email, first_seen_at)
        VALUES ('cpersonjana000000000000', 'jana.vesela@vednemesicnik.test', ${LATER})`)
      await db.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
          created_at, verified_at)
        VALUES ('crequestother00000000000', 'other', 'Ida', 'Malá', 'ida.mala@external.test',
          ${AT}, ${AT})`)
      await db.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
        VALUES ('ccodeother00000000000000', 'crequestother00000000000', 'hash-other', ${AT},
          ${EXPIRES})`)

      await db.migrate(migrations, { direction: 'down', step: 1 })

      assert.deepEqual(await authorsBefore(db), before)
      assert.deepEqual(await rows(db, 'SELECT * FROM requests ORDER BY rowid'), requestsBefore)
      assert.deepEqual(await rows(db, 'SELECT code_hash FROM codes'), [{ code_hash: 'hash-eva' }])
      assert.deepEqual(
        await rows(
          db,
          `SELECT removed_at FROM administrators WHERE email = 'jana.vesela@vednemesicnik.test'`,
        ),
        [{ removed_at: LATER }],
      )
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
    } finally {
      await opened.close()
    }
  })
})
