import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { withMigrations } from '../fixtures/migrations-folder.ts'
import { downSql } from './down-sql.server.ts'
import { tryMigration } from './migration-trial.server.ts'
import { roundTripDepartures } from './round-trip.server.ts'

const FIRST = '20260101120000_notes'
const SECOND = '20260102120000_change'

/* Marks go with their note, and a trigger counts them. */
const SCHEMA = `
CREATE TABLE notes (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  author TEXT,
  marks INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE UNIQUE INDEX notes_author ON notes (author) WHERE author IS NOT NULL;
CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL,
  note_id TEXT NOT NULL REFERENCES notes (id) ON DELETE CASCADE
) STRICT;
CREATE TRIGGER count_marks AFTER INSERT ON marks
BEGIN
  UPDATE notes SET marks = marks + 1 WHERE id = NEW.note_id;
END;
`

const SEED = {
  notes: [
    { author: null, id: 'z', label: 'First' },
    { author: 'jana.novakova@vednemesicnik.test', id: 'a', label: 'Second' },
  ],
  marks: [{ id: 'm1', note_id: 'z' }],
}

/** Writes the `down.sql` of `up`, takes the seeded database there and back and hands it over. */
async function undone(up: string): Promise<string> {
  let first = { down: 'DROP TABLE marks;\nDROP TABLE notes;', up: SCHEMA }
  let down = await withMigrations({ [FIRST]: first, [SECOND]: { up } }, (directory) =>
    downSql(directory),
  )
  await withMigrations({ [FIRST]: first, [SECOND]: { down, up } }, async (directory) => {
    assert.deepEqual(await roundTripDepartures(directory), [])
    await tryMigration(directory, SECOND, SEED, async (trial) => {
      await trial.up()
      await trial.down()
      await trial.holds()
      assert.deepEqual(await trial.counts(['marks', 'notes']), { marks: 1, notes: 2 })
    })
  })
  return down
}

describe('downSql', () => {
  it('drops what up.sql made, the last first', async () => {
    let down = await undone(`
      CREATE TABLE tags (id TEXT PRIMARY KEY NOT NULL) STRICT;
      CREATE TABLE note_tags (
        tag_id TEXT NOT NULL REFERENCES tags (id), note_id TEXT NOT NULL REFERENCES notes (id),
        PRIMARY KEY (tag_id, note_id)
      ) STRICT;
      CREATE INDEX note_tags_note ON note_tags (note_id);
      CREATE INDEX marks_note ON marks (note_id);
    `)

    assert.equal(
      down,
      `-- Undoes \`up.sql\`.

DROP INDEX marks_note;

DROP TABLE note_tags;
DROP TABLE tags;
`,
    )
  })

  it('takes added columns away without a rebuild, though one’s check names another', async () => {
    let down = await undone(`
      ALTER TABLE notes ADD COLUMN read_at TEXT;
      ALTER TABLE notes ADD COLUMN read_by TEXT CHECK (read_by IS NULL OR read_at IS NOT NULL);
      CREATE INDEX notes_read_at ON notes (read_at);
    `)

    assert.equal(
      down,
      `-- Undoes \`up.sql\`.

DROP INDEX notes_read_at;

ALTER TABLE notes DROP COLUMN read_by;
ALTER TABLE notes DROP COLUMN read_at;
`,
    )
  })

  it('makes a dropped table again, empty, with its index and trigger', async () => {
    let up = 'DROP TABLE marks;'
    let first = {
      down: '-- Never run.',
      up: `${SCHEMA}CREATE INDEX marks_note ON marks (note_id);`,
    }
    let down = await withMigrations({ [FIRST]: first, [SECOND]: { up } }, (directory) =>
      downSql(directory),
    )
    assert.equal(
      down,
      `-- Undoes \`up.sql\`.

-- Check: marks comes back empty.
CREATE TABLE marks (
  id TEXT PRIMARY KEY NOT NULL,
  note_id TEXT NOT NULL REFERENCES notes (id) ON DELETE CASCADE
) STRICT;
CREATE INDEX marks_note ON marks (note_id);

CREATE TRIGGER count_marks AFTER INSERT ON marks
BEGIN
  UPDATE notes SET marks = marks + 1 WHERE id = NEW.note_id;
END;
`,
    )
  })

  it('says where the rows of a renamed table are, whose index it can make again', async () => {
    let first = {
      up: `CREATE TABLE tags (id TEXT PRIMARY KEY NOT NULL, label TEXT) STRICT;
        CREATE INDEX tags_label ON tags (label);`,
    }
    let down = await withMigrations(
      { [FIRST]: first, [SECOND]: { up: 'ALTER TABLE tags RENAME TO labels;' } },
      (directory) => downSql(directory),
    )
    assert.ok(
      down.includes(
        '-- Check: tags comes back empty and labels goes with its rows. If up.sql renamed it, rename it back.',
      ),
    )
  })

  it('asks about the rows a check or a unique index of the old table refuses', async () => {
    let first = {
      up: `CREATE TABLE notices (
        id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('a')), email TEXT UNIQUE
      ) STRICT;`,
    }
    let up = `-- data-table/transaction: none
      PRAGMA foreign_keys = OFF; BEGIN;
      DROP TABLE notices;
      CREATE TABLE notices (
        id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('a', 'b')), email TEXT
      ) STRICT;
      COMMIT; PRAGMA foreign_keys = ON;`
    let down = await withMigrations({ [FIRST]: first, [SECOND]: { up } }, (directory) =>
      downSql(directory),
    )
    assert.deepEqual(
      down.split('\n').filter((line) => line.startsWith('-- Check: ')),
      [
        `-- Check: CHECK (kind IN ('a')) is new here, so delete or translate the rows it refuses.`,
        '-- Check: email is unique only here, so settle the rows that share a value.',
      ],
    )
  })

  it('rebuilds a table others refer to in a frame of its own, keeping every row', async () => {
    let up = `-- data-table/transaction: none
PRAGMA foreign_keys = OFF;
BEGIN;
DROP TRIGGER count_marks;
CREATE TABLE notes_new (
  id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, marks INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO notes_new (rowid, id, title, marks) SELECT rowid, id, label, marks FROM notes;
DROP TABLE notes;
ALTER TABLE notes_new RENAME TO notes;
CREATE TRIGGER count_marks AFTER INSERT ON marks
BEGIN
  UPDATE notes SET marks = marks + 1 WHERE id = NEW.note_id;
END;
COMMIT;
PRAGMA foreign_keys = ON;
`
    let first = { up: SCHEMA }
    let down = await withMigrations({ [FIRST]: first, [SECOND]: { up } }, (directory) =>
      downSql(directory),
    )
    assert.ok(down.startsWith('-- data-table/transaction: none\n--\n-- Undoes `up.sql`.\n'))
    assert.deepEqual(
      down.split('\n').filter((line) => line.startsWith('-- Check: ')),
      [
        '-- Check: label is required and has nothing to copy, so give it a value.',
        '-- Check: author comes back without the values up.sql dropped.',
        '-- Check: notes_author is unique and new here, so settle the rows that share a value.',
      ],
    )

    let settled = down
      .replace('(rowid, id, marks)', '(rowid, id, label, marks)')
      .replace('  t.id,\n', '  t.id,\n  t.title,\n')
    await withMigrations({ [FIRST]: first, [SECOND]: { down: settled, up } }, async (directory) => {
      await tryMigration(directory, SECOND, SEED, async (trial) => {
        await trial.up()
        await trial.down()
        await trial.holds()
        assert.deepEqual(await trial.rows('SELECT label, marks FROM notes ORDER BY rowid'), [
          { label: 'First', marks: 1 },
          { label: 'Second', marks: 0 },
        ])
        await trial.rows(`INSERT INTO marks (id, note_id) VALUES ('m2', 'a')`)
        assert.deepEqual(await trial.rows(`SELECT marks FROM notes WHERE id = 'a'`), [{ marks: 1 }])
      })
    })
  })

  it('refuses to rebuild a table others refer to inside the runner’s transaction', async () => {
    await assert.rejects(
      undone(`ALTER TABLE notes RENAME COLUMN label TO title;`),
      /undoing it rebuilds notes, which other rows refer to/,
    )
  })

  it('refuses the same for a reference to a column other than the key', async () => {
    let first = {
      up: `CREATE TABLE people (id TEXT PRIMARY KEY NOT NULL, email TEXT UNIQUE, name TEXT CHECK (name != '')) STRICT;
        CREATE TABLE seen (
          id TEXT PRIMARY KEY NOT NULL, email TEXT REFERENCES people (email) ON DELETE CASCADE
        ) STRICT;`,
    }
    await assert.rejects(
      withMigrations(
        { [FIRST]: first, [SECOND]: { up: 'ALTER TABLE people DROP COLUMN name;' } },
        (directory) => downSql(directory),
      ),
      /undoing it rebuilds people, which other rows refer to/,
    )
  })

  it('refuses a migration that changes rows alone', async () => {
    await assert.rejects(
      undone(`UPDATE notes SET label = trim(label);`),
      /up\.sql leaves the schema as it was/,
    )
  })
})
