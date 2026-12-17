import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { isRowId, newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { type Database, sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, openDatabase } from './database.server.ts'

/**
 * `20261225120000_cuid_row_ids` rebuilds every table that has a counted row ID or refers to one,
 * with the integers turned into CUIDs. A database from before it keeps every row, every reference,
 * the order its rows were written in, the slots a waiting vote chose and the key each e-mail was
 * sent under.
 */

const BEFORE = '20261224130000_association_calendar_has_meet'
const CUIDS = '20261225120000_cuid_row_ids'
const AT = '2026-12-17T09:00:00.000Z'
const LATER = '2026-12-18T09:00:00.000Z'
const ORGANISER = 'jakub.novak@vednemesicnik.test'
const MEMBER = 'eva.mala@vednemesicnik.test'
const GUEST = 'petr.host@external.test'

const COUNTED = [
  'calendar_events',
  'guest_links',
  'invitable_groups',
  'invitees',
  'limit_events',
  'notices',
  'open_links',
  'organiser_groups',
  'pending_votes',
  'slots',
  'users',
]

const EVERY_TABLE = [...COUNTED, 'event_detail_changes', 'meetings', 'people', 'votes']

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT i.email, s.starts_at, v.value FROM votes v
     JOIN invitees i ON i.id = v.invitee_id JOIN slots s ON s.id = v.slot_id
     ORDER BY i.email, s.starts_at`,
  `SELECT i.email, g.token_hash FROM guest_links g JOIN invitees i ON i.id = g.invitee_id
     ORDER BY g.token_hash`,
  `SELECT n.kind, i.email, n.status FROM notices n LEFT JOIN invitees i ON i.id = n.invitee_id
     ORDER BY n.kind, i.email`,
  `SELECT p.email, o.key FROM pending_votes p JOIN open_links o ON o.id = p.open_link_id
     ORDER BY p.email`,
  `SELECT e.event_id, s.starts_at FROM calendar_events e LEFT JOIN slots s ON s.id = e.slot_id
     ORDER BY e.event_id`,
  `SELECT c.id, e.event_id FROM event_detail_changes c
     JOIN calendar_events e ON e.id = c.calendar_event_id ORDER BY c.id`,
]

/* The order the rows of each table were written in, by what they say. */
const WRITING_ORDER: Record<string, string> = {
  invitees: 'email',
  notices: 'kind',
  slots: 'starts_at',
  users: 'email',
}

const INDEXES = `SELECT name, sql FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL
  ORDER BY name`

/* A notice's ID is in the key its e-mail was sent under, so a rollback gives each its own back. */
const NOTICE_IDS = `SELECT id, kind FROM notices ORDER BY id`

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

async function writingOrder(db: Database, orderedBy: 'id' | 'rowid') {
  let found: Record<string, unknown[]> = {}
  for (let [table, column] of Object.entries(WRITING_ORDER)) {
    found[table] = await rows(db, `SELECT ${column} FROM ${table} ORDER BY ${orderedBy}`)
  }
  return found
}

/* The slots a waiting vote chose, by their starts, whatever the IDs in its JSON are. */
async function waitingChoices(db: Database) {
  return rows(
    db,
    `SELECT p.email, s.starts_at, choice.value FROM pending_votes p, json_each(p.choices) choice
       JOIN slots s ON s.id = choice.key
     ORDER BY p.email, s.starts_at`,
  )
}

/*
 * A row in every table. The slots and invitees were written against the order of their IDs, and
 * a notice between two others was deleted, so the notices' IDs have a gap a rollback keeps.
 */
async function seededBeforeCuids() {
  let opened = openDatabase(':memory:')
  let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
  await opened.database.migrate(migrations, { to: BEFORE })
  let db = opened.database
  await db.exec(sql`INSERT INTO users (id, email, display_name, admin_since, added_at)
    VALUES (2, ${ORGANISER}, 'Jakub Novák', ${AT}, ${AT})`)
  await db.exec(sql`INSERT INTO users (id, email, display_name, admin_since, added_at)
    VALUES (1, ${MEMBER}, 'Eva Malá', NULL, ${LATER})`)
  await db.exec(sql`INSERT INTO organiser_groups (id, email, name, added_at)
    VALUES (1, 'vybor@vednemesicnik.test', 'Výbor spolku', ${AT})`)
  await db.exec(sql`INSERT INTO invitable_groups (id, email, name, added_at)
    VALUES (1, 'redakce@vednemesicnik.test', 'Redakce', ${AT})`)
  await db.exec(sql`INSERT INTO limit_events (id, kind, key, at)
    VALUES (1, 'link-client', 'a1b2c3', ${AT})`)
  await db.exec(sql`INSERT INTO meetings (key, organiser_email, title, description, place,
      duration_minutes, has_meet, are_votes_visible, deadline, state, created_at,
      submission_key)
    VALUES ('m1', ${ORGANISER}, 'Redakční rada · prosinec', '', '', 90, 1, 0, '2026-12-20',
      'confirmed', ${AT}, 'form-1')`)
  await db.exec(sql`INSERT INTO slots (id, meeting_key, starts_at)
    VALUES (5, 'm1', '2026-12-22T18:00')`)
  await db.exec(sql`INSERT INTO slots (id, meeting_key, starts_at)
    VALUES (3, 'm1', '2026-12-23T18:00')`)
  for (let [email, kind] of [
    [ORGANISER, 'domain'],
    [MEMBER, 'domain'],
    [GUEST, 'guest'],
  ] as const) {
    await db.exec(sql`INSERT INTO people (email, name, kind) VALUES (${email}, NULL, ${kind})`)
  }
  await db.exec(sql`INSERT INTO invitees (id, meeting_key, email) VALUES (7, 'm1', ${ORGANISER})`)
  await db.exec(sql`INSERT INTO invitees (id, meeting_key, email) VALUES (2, 'm1', ${MEMBER})`)
  await db.exec(sql`INSERT INTO invitees (id, meeting_key, email, arrived_via)
    VALUES (4, 'm1', ${GUEST}, 'open-link')`)
  await db.exec(sql`INSERT INTO votes (invitee_id, slot_id, value) VALUES (2, 5, 'yes')`)
  await db.exec(sql`INSERT INTO votes (invitee_id, slot_id, value) VALUES (2, 3, 'no')`)
  await db.exec(sql`INSERT INTO votes (invitee_id, slot_id, value) VALUES (4, 3, 'maybe')`)
  await db.exec(sql`INSERT INTO guest_links (id, invitee_id, token_hash, created_at)
    VALUES (1, 4, 'hash-guest', ${AT})`)
  await db.exec(sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status,
      created_at)
    VALUES ('m1', 2, ${ORGANISER}, 'invitation', 'sent', ${AT})`)
  await db.exec(sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status,
      created_at)
    VALUES ('m1', 2, ${ORGANISER}, 'link-again', 'sent', ${AT})`)
  await db.exec(sql`DELETE FROM notices WHERE kind = 'link-again'`)
  await db.exec(sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status,
      created_at)
    VALUES ('m1', 2, ${ORGANISER}, 'reminder', 'pending', ${LATER})`)
  await db.exec(sql`INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status,
      created_at)
    VALUES ('m1', NULL, ${ORGANISER}, 'vote-confirmation', 'sent', ${LATER})`)
  await db.exec(sql`INSERT INTO open_links (id, meeting_key, key, created_at)
    VALUES (1, 'm1', 'open-key-1', ${AT})`)
  await db.exec(sql`INSERT INTO pending_votes (id, open_link_id, email, name, choices,
      token_hash, created_at)
    VALUES (1, 1, 'jana.cerna@external.test', 'Jana Černá', '{"5":"yes","3":"maybe"}',
      'hash-pending', ${AT})`)
  await db.exec(sql`INSERT INTO calendar_events (id, meeting_key, slot_id, calendar,
      calendar_id, event_id, request_id, status, starts_at, ends_at, has_meet, attempted_at,
      created_at, deleted_at)
    VALUES (1, 'm1', 3, 'association', 'calendar-1', 'event1old', 'request-1', 'created',
      '2026-12-23T18:00', '2026-12-23T19:30', 1, ${AT}, ${AT}, ${AT})`)
  await db.exec(sql`INSERT INTO calendar_events (id, meeting_key, slot_id, calendar,
      calendar_id, event_id, request_id, status, starts_at, ends_at, has_meet, attempted_at,
      created_at)
    VALUES (2, 'm1', 5, 'association', 'calendar-1', 'event2new', 'request-2', 'created',
      '2026-12-22T18:00', '2026-12-22T19:30', 1, ${LATER}, ${LATER})`)
  await db.exec(sql`INSERT INTO event_detail_changes (id, calendar_event_id, title, sent_at)
    VALUES ('0f2c9a5e-1b4d-4c6e-9a7f-3d2e1c0b9a8f', 2, 'Redakční rada · leden', ${LATER})`)
  return { db, migrations, opened }
}

describe('the CUID row IDs migration (#1539)', () => {
  it('keeps every row and every reference, with a CUID for every counted ID', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let countsBefore = await counts(db)
      let referencesBefore = await references(db)
      let indexesBefore = await rows(db, INDEXES)

      await db.migrate(migrations, { to: CUIDS })

      assert.deepEqual(await counts(db), countsBefore)
      assert.deepEqual(await references(db), referencesBefore)
      assert.deepEqual(await rows(db, INDEXES), indexesBefore)
      for (let table of COUNTED) {
        for (let row of await rows(db, `SELECT id FROM ${table}`)) {
          assert.ok(isRowId(row['id']), `${table}: ${String(row['id'])}`)
        }
      }
      assert.deepEqual(await rows(db, 'SELECT id FROM event_detail_changes'), [
        { id: '0f2c9a5e-1b4d-4c6e-9a7f-3d2e1c0b9a8f' },
      ])
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
      assert.deepEqual(await rows(db, 'PRAGMA foreign_keys'), [{ foreign_keys: 1 }])
      assert.deepEqual(await rows(db, "SELECT name FROM sqlite_schema WHERE type = 'trigger'"), [])
    } finally {
      await opened.close()
    }
  })

  it('keeps the order the rows were written in for ORDER BY rowid', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let before = await writingOrder(db, 'id')
      await db.migrate(migrations, { to: CUIDS })
      assert.deepEqual(await writingOrder(db, 'rowid'), before)
    } finally {
      await opened.close()
    }
  })

  it('keeps the slots a waiting vote chose', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let before = await waitingChoices(db)
      await db.migrate(migrations, { to: CUIDS })
      assert.deepEqual(await waitingChoices(db), before)
      assert.equal(before.length, 2)
    } finally {
      await opened.close()
    }
  })

  it('keeps the key each e-mail was sent under', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      await db.migrate(migrations, { to: CUIDS })
      assert.deepEqual(await rows(db, 'SELECT kind, mail_key FROM notices ORDER BY rowid'), [
        { kind: 'invitation', mail_key: 'm1:invitation:1' },
        { kind: 'reminder', mail_key: 'm1:reminder:3' },
        { kind: 'vote-confirmation', mail_key: 'm1:vote-confirmation:4' },
      ])
    } finally {
      await opened.close()
    }
  })

  it('refuses a row without an ID or a boolean out of 0 and 1, and still cascades', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      await db.migrate(migrations, { to: CUIDS })
      await assert.rejects(
        db.exec(sql`INSERT INTO organiser_groups (email, added_at)
          VALUES ('rada@vednemesicnik.test', ${AT})`),
      )
      await assert.rejects(db.exec(sql`UPDATE meetings SET has_meet = 2`))
      await assert.rejects(db.exec(sql`UPDATE meetings SET are_votes_visible = 2`))
      await assert.rejects(db.exec(sql`UPDATE calendar_events SET has_meet = 2`))
      await assert.rejects(db.exec(sql`UPDATE calendar_events SET is_moved = 2`))

      await db.exec(sql`DELETE FROM invitees WHERE email = ${MEMBER}`)
      await db.exec(sql`DELETE FROM slots WHERE starts_at = '2026-12-22T18:00'`)

      assert.deepEqual(await rows(db, 'SELECT value FROM votes'), [{ value: 'maybe' }])
      assert.deepEqual(await rows(db, 'SELECT kind FROM notices'), [{ kind: 'vote-confirmation' }])
      assert.deepEqual(
        await rows(db, 'SELECT event_id, slot_id FROM calendar_events ORDER BY rowid DESC LIMIT 1'),
        [{ event_id: 'event2new', slot_id: null }],
      )
    } finally {
      await opened.close()
    }
  })

  it('numbers a notice written since the migration after the ones it gives back', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      await db.migrate(migrations, { to: CUIDS })
      let id = newRowId()
      await db.exec(sql`INSERT INTO notices (id, meeting_key, invitee_id, organiser_email, kind,
          status, created_at, mail_key)
        SELECT ${id}, 'm1', invitees.id, ${ORGANISER}, 'reminder', 'pending', ${LATER},
          ${`m1:reminder:${id}`}
        FROM invitees WHERE email = ${MEMBER}`)

      await db.migrate(migrations, { direction: 'down', step: 1 })

      assert.deepEqual(await rows(db, NOTICE_IDS), [
        { id: 1, kind: 'invitation' },
        { id: 3, kind: 'reminder' },
        { id: 4, kind: 'vote-confirmation' },
        { id: 5, kind: 'reminder' },
      ])
      await db.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status,
          created_at)
        VALUES ('m1', ${ORGANISER}, 'vote-confirmation', 'sent', ${LATER})`)
      let [newest] = await rows(db, 'SELECT max(id) AS id FROM notices')
      assert.equal(newest?.['id'], 6)
    } finally {
      await opened.close()
    }
  })

  it('rolls back to counted integers in the order the rows were written', async () => {
    let { db, migrations, opened } = await seededBeforeCuids()
    try {
      let countsBefore = await counts(db)
      let referencesBefore = await references(db)
      let choicesBefore = await waitingChoices(db)
      let indexesBefore = await rows(db, INDEXES)
      let orderBefore = await rows(db, 'SELECT starts_at FROM slots ORDER BY id')
      let noticesBefore = await rows(db, NOTICE_IDS)
      await db.migrate(migrations, { to: CUIDS })

      await db.migrate(migrations, { direction: 'down', step: 1 })

      assert.deepEqual(await counts(db), countsBefore)
      assert.deepEqual(await references(db), referencesBefore)
      assert.deepEqual(await waitingChoices(db), choicesBefore)
      assert.deepEqual(await rows(db, INDEXES), indexesBefore)
      assert.deepEqual(await rows(db, 'SELECT starts_at FROM slots ORDER BY id'), orderBefore)
      assert.deepEqual(await rows(db, NOTICE_IDS), noticesBefore)
      for (let row of await rows(db, 'SELECT id FROM invitees')) {
        assert.equal(typeof row['id'], 'number')
      }
      assert.deepEqual(await rows(db, 'PRAGMA foreign_key_check'), [])
      assert.deepEqual(await rows(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
    } finally {
      await opened.close()
    }
  })
})
