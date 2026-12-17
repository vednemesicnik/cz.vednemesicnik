import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { migrateDatabase, openDatabase } from './database.server.ts'
import { schemaDepartures } from './schema-conventions.server.ts'

/* What every table below may keep: a CUID key, a one-row table, a composite key, a boolean. */
const KEEPING = `
CREATE TABLE sections (
  id TEXT PRIMARY KEY NOT NULL,
  "keeps_content" INTEGER NOT NULL DEFAULT 0 CHECK ( keeps_content
    IN (0,1) ),
  name TEXT NOT NULL
) STRICT;

CREATE TABLE app_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL
) STRICT;

CREATE TABLE authors (
  section_id TEXT NOT NULL REFERENCES sections (id),
  position INTEGER NOT NULL,
  PRIMARY KEY (section_id, position)
) STRICT;

CREATE TABLE people (
  email TEXT PRIMARY KEY,
  is_admin INTEGER NOT NULL CHECK (is_admin IN (0, 1))
) STRICT;
`

async function departuresOf(sql: string) {
  let directory = await mkdtemp(join(tmpdir(), 'server-kit-schema-'))
  await mkdir(join(directory, '20260101120000_schema'))
  await writeFile(join(directory, '20260101120000_schema', 'up.sql'), sql)
  let { close, database } = openDatabase(':memory:')
  try {
    await migrateDatabase(database, directory)
    return await schemaDepartures(database)
  } finally {
    await close()
    await rm(directory, { force: true, recursive: true })
  }
}

describe('schemaDepartures', () => {
  it('finds none in a schema that keeps the conventions, the runner’s journal left out', async () => {
    assert.deepEqual(await departuresOf(KEEPING), [])
  })

  it('finds a table that is not STRICT', async () => {
    assert.deepEqual(await departuresOf('CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL);'), [
      'notes: the table is not STRICT',
    ])
  })

  it('finds a counted key, a one-row table without its check included', async () => {
    assert.deepEqual(
      await departuresOf(`
        CREATE TABLE notes (id INTEGER PRIMARY KEY) STRICT;
        CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id > 0)) STRICT;
      `),
      [
        'notes.id: a primary key is INTEGER, not TEXT',
        'settings.id: a primary key is INTEGER, not TEXT',
      ],
    )
  })

  it('finds a reference that is not TEXT, declared or named so', async () => {
    assert.deepEqual(
      await departuresOf(`
        CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL) STRICT;
        CREATE TABLE marks (
          id TEXT PRIMARY KEY NOT NULL,
          note INTEGER REFERENCES notes (id),
          issue_id INTEGER,
          position INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE votes (
          note_id INTEGER NOT NULL REFERENCES notes (id),
          slot_id INTEGER NOT NULL,
          PRIMARY KEY (note_id, slot_id)
        ) STRICT;
      `),
      [
        'marks.note: a reference is INTEGER, not TEXT',
        'marks.issue_id: a reference is INTEGER, not TEXT',
        'votes.note_id: a reference is INTEGER, not TEXT',
        'votes.slot_id: a reference is INTEGER, not TEXT',
      ],
    )
  })

  it('finds a table SQLite numbers its keys for, and none of SQLite’s own tables', async () => {
    assert.deepEqual(
      await departuresOf('CREATE TABLE notes (id INTEGER PRIMARY KEY AUTOINCREMENT) STRICT;'),
      ['notes.id: a primary key is INTEGER, not TEXT'],
    )
  })

  it('reads a table’s own SQL, not a trigger’s of the same name', async () => {
    assert.deepEqual(
      await departuresOf(`
        CREATE TABLE people (
          email TEXT PRIMARY KEY,
          is_admin INTEGER NOT NULL CHECK (is_admin IN (0, 1))
        ) STRICT;
        CREATE TRIGGER people AFTER INSERT ON people BEGIN SELECT 1; END;
      `),
      [],
    )
  })

  it('finds a boolean without its check, with another check, nullable or not an integer', async () => {
    assert.deepEqual(
      await departuresOf(`
        CREATE TABLE meetings (
          key TEXT PRIMARY KEY,
          has_meet INTEGER NOT NULL DEFAULT 0,
          is_moved INTEGER NOT NULL CHECK (is_moved IN (0, 2)),
          can_edit TEXT NOT NULL CHECK (can_edit IN (0, 1)),
          is_open INTEGER CHECK (is_open IN (0, 1)),
          are_votes_visible INTEGER NOT NULL
        ) STRICT;
      `),
      [
        'meetings.has_meet: a boolean is not INTEGER NOT NULL with CHECK (has_meet IN (0, 1))',
        'meetings.is_moved: a boolean is not INTEGER NOT NULL with CHECK (is_moved IN (0, 1))',
        'meetings.can_edit: a boolean is not INTEGER NOT NULL with CHECK (can_edit IN (0, 1))',
        'meetings.is_open: a boolean is not INTEGER NOT NULL with CHECK (is_open IN (0, 1))',
        'meetings.are_votes_visible: a boolean is not INTEGER NOT NULL with CHECK (are_votes_visible IN (0, 1))',
      ],
    )
  })
})
