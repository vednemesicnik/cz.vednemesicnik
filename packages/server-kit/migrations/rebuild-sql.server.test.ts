import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { withMigrations } from '../fixtures/migrations-folder.ts'
import { isRowId } from '../row-id.server.ts'
import { readRow } from '../row-reader.server.ts'
import { downSql } from './down-sql.server.ts'
import { tryMigration } from './migration-trial.server.ts'
import { rebuildSql } from './rebuild-sql.server.ts'
import { roundTripDepartures } from './round-trip.server.ts'

const FIRST = '20260101120000_notes'
const SECOND = '20260102120000_rebuild'

const SCHEMA = `
CREATE TABLE notes (
  id INTEGER PRIMARY KEY,
  label TEXT NOT NULL,
  marks INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX notes_label ON notes (label);
CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL,
  note_id INTEGER NOT NULL REFERENCES notes (id) ON DELETE CASCADE,
  is_new INTEGER NOT NULL
) STRICT;
CREATE TRIGGER count_marks AFTER INSERT ON marks
BEGIN
  UPDATE notes SET marks = marks + 1 WHERE id = NEW.note_id;
END;
`

const SEED = {
  notes: [
    { id: 7, label: 'Later' },
    { id: 3, label: 'Earlier' },
  ],
  marks: [
    { id: 'z', is_new: 1, note_id: 7 },
    { id: 'a', is_new: 0, note_id: 3 },
  ],
}

const REFERENCES = `SELECT marks.id, notes.label FROM marks
  JOIN notes ON notes.id = marks.note_id ORDER BY marks.rowid`

function rebuilt(draft: string): Promise<string> {
  return withMigrations({ [FIRST]: { up: SCHEMA }, [SECOND]: { up: draft } }, (directory) =>
    rebuildSql(directory),
  )
}

describe('rebuildSql', () => {
  it('writes the whole migration of one table under the draft’s own comment', async () => {
    assert.equal(
      await rebuilt(`-- A mark may have no note.
CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL,
  note_id INTEGER REFERENCES notes (id) ON DELETE CASCADE,
  is_new INTEGER NOT NULL CHECK (is_new IN (0, 1))
) STRICT; -- Read by the digest.
`),
      `-- data-table/transaction: none
--
-- A mark may have no note.
-- Read by the digest.

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TRIGGER count_marks;

-- marks
-- Check: CHECK (is_new IN (0, 1)) is new here, so delete or translate the rows it refuses.
CREATE TABLE marks_new (
  id TEXT PRIMARY KEY NOT NULL,
  note_id INTEGER REFERENCES notes (id) ON DELETE CASCADE,
  is_new INTEGER NOT NULL CHECK (is_new IN (0, 1))
) STRICT;

INSERT INTO marks_new (rowid, id, note_id, is_new)
SELECT
  t.rowid,
  t.id,
  t.note_id,
  t.is_new
FROM marks AS t
ORDER BY t.rowid;
DROP TABLE marks;
ALTER TABLE marks_new RENAME TO marks;

CREATE TRIGGER count_marks AFTER INSERT ON marks
BEGIN
  UPDATE notes SET marks = marks + 1 WHERE id = NEW.note_id;
END;

COMMIT;

PRAGMA foreign_keys = ON;
`,
    )
  })

  it('turns counted IDs into CUIDs with every reference, and back into the same numbers', async () => {
    let up = await rebuilt(`
CREATE TABLE notes (
  id TEXT PRIMARY KEY NOT NULL, label TEXT NOT NULL, marks INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL,
  note_id TEXT NOT NULL REFERENCES notes (id) ON DELETE CASCADE,
  is_new INTEGER NOT NULL
) STRICT;
`)
    let first = { down: 'DROP TABLE marks;\nDROP TABLE notes;', up: SCHEMA }
    let down = await withMigrations({ [FIRST]: first, [SECOND]: { up } }, (directory) =>
      downSql(directory),
    )
    await withMigrations({ [FIRST]: first, [SECOND]: { down, up } }, async (directory) => {
      assert.deepEqual(await roundTripDepartures(directory), [])
      await tryMigration(directory, SECOND, SEED, async (trial) => {
        let references = await trial.rows(REFERENCES)

        await trial.up()
        await trial.holds()
        assert.deepEqual(await trial.rows(REFERENCES), references)
        for (let note of await trial.rows('SELECT id FROM notes')) {
          assert.ok(isRowId(readRow('notes', note).text('id')))
        }
        assert.deepEqual(await trial.rows('SELECT label, marks FROM notes ORDER BY rowid'), [
          { label: 'Earlier', marks: 1 },
          { label: 'Later', marks: 1 },
        ])
        assert.deepEqual(await trial.rows(`SELECT name FROM sqlite_temp_schema`), [])

        await trial.down()
        await trial.holds()
        assert.deepEqual(await trial.rows(REFERENCES), references)
        assert.deepEqual(await trial.rows('SELECT id, label FROM notes ORDER BY id'), [
          { id: 3, label: 'Earlier' },
          { id: 7, label: 'Later' },
        ])
      })
    })
  })

  it('takes an index of the draft in place of the one it had', async () => {
    let up = await rebuilt(`
CREATE TABLE notes (id INTEGER PRIMARY KEY, label TEXT, marks INTEGER NOT NULL DEFAULT 0) STRICT;
CREATE UNIQUE INDEX notes_label ON notes (label);
`)
    assert.ok(up.includes('CREATE UNIQUE INDEX notes_label ON notes (label);'))
    assert.ok(!up.includes('CREATE INDEX notes_label'))
  })

  it('takes a draft that opens with the transaction directive', async () => {
    let up = await rebuilt(`-- data-table/transaction: none
CREATE TABLE notes (id INTEGER PRIMARY KEY, label TEXT, marks INTEGER NOT NULL DEFAULT 0) STRICT;
`)
    assert.equal(up.split('data-table/transaction').length, 2)
  })

  it('takes a reference to a table the migration is to make once the rebuild is written', async () => {
    let up = await rebuilt(`CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL, is_new INTEGER NOT NULL,
  note_id INTEGER NOT NULL REFERENCES entries (id), tag_id TEXT REFERENCES tags (id)
) STRICT;`)
    assert.deepEqual(
      up.split('\n').filter((line) => line.startsWith('-- Check: ')),
      [
        '-- Check: tag_id refers to tags, which is still to be made here.',
        '-- Check: note_id refers to entries, which is still to be made here, with a row for every value note_id holds.',
      ],
    )
  })

  it('refuses to leave a reference on the old IDs', async () => {
    await assert.rejects(
      rebuilt(
        'CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, label TEXT NOT NULL, marks INTEGER NOT NULL DEFAULT 0) STRICT;',
      ),
      /marks\.note_id refers to notes, whose key becomes TEXT, and stays INTEGER/,
    )
  })

  it('refuses a rebuild that would fail, with SQLite’s reason', async () => {
    await assert.rejects(
      rebuilt('CREATE TABLE notes (id INTEGER PRIMARY KEY, marks INTEGER NOT NULL) STRICT;'),
      /the rebuild written from this draft fails \(.*no such column: label/,
    )
  })

  it('says what the schemas leave open', async () => {
    let up = await rebuilt(`
CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL, note_id TEXT NOT NULL, author TEXT NOT NULL
) STRICT;
`)
    assert.deepEqual(
      up.split('\n').filter((line) => line.startsWith('-- Check: ')),
      [
        '-- Check: is_new is not in the new table, so its values are lost.',
        '-- Check: author is required and has nothing to copy, so give it a value.',
        '-- Check: note_id was INTEGER and is TEXT, so translate its values.',
      ],
    )
  })

  it('asks about a narrower key, a new unique index and a reference to another column', async () => {
    let first = {
      up: `CREATE TABLE people (
          id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE
        ) STRICT;
        CREATE TABLE seen (
          person TEXT NOT NULL REFERENCES people (email), day TEXT NOT NULL, PRIMARY KEY (person, day)
        ) STRICT;`,
    }
    let draft = `CREATE TABLE seen (
        person TEXT PRIMARY KEY NOT NULL REFERENCES people, day TEXT NOT NULL
      ) STRICT;
      CREATE UNIQUE INDEX seen_day ON seen (day) WHERE day > '2026';`
    let up = await withMigrations({ [FIRST]: first, [SECOND]: { up: draft } }, (directory) =>
      rebuildSql(directory),
    )
    assert.deepEqual(
      up.split('\n').filter((line) => line.startsWith('-- Check: ')),
      [
        '-- Check: person is unique only here, so settle the rows that share a value.',
        '-- Check: person refers to people.id only here, so translate the values no row there has.',
        '-- Check: seen_day is unique and new here, so settle the rows that share a value.',
      ],
    )
  })

  it('refuses an up.sql that is written already, a new table and no change', async () => {
    let written = await rebuilt(
      'CREATE TABLE notes (id INTEGER PRIMARY KEY, label TEXT, marks INTEGER) STRICT;',
    )
    await assert.rejects(rebuilt(written), /up\.sql is not a draft of a rebuild/)
    await assert.rejects(
      rebuilt(`CREATE TABLE notes (id INTEGER PRIMARY KEY, label TEXT, marks INTEGER) STRICT;
        UPDATE notes SET label = NULL WHERE label = 'none';`),
      /it also holds: UPDATE notes SET label = NULL/,
    )
    await assert.rejects(
      rebuilt('CREATE TABLE tags (id TEXT PRIMARY KEY NOT NULL) STRICT;'),
      /there is no table tags to rebuild/,
    )
    await assert.rejects(
      rebuilt(
        'CREATE TABLE notes (id INTEGER PRIMARY KEY, label TEXT NOT NULL, marks INTEGER NOT NULL DEFAULT 0) STRICT;',
      ),
      /there is nothing to rebuild/,
    )
  })
})
