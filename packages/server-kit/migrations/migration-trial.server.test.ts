import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { withMigrations } from '../fixtures/migrations-folder.ts'
import { tryMigration } from './migration-trial.server.ts'

const MIGRATIONS = {
  '20260101120000_notes': {
    up: `CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL) STRICT;
      CREATE TABLE marks (note_id TEXT NOT NULL REFERENCES notes (id), "order" INTEGER) STRICT;`,
  },
  '20260102120000_label': {
    down: 'ALTER TABLE notes DROP COLUMN label;',
    up: `ALTER TABLE notes ADD COLUMN label TEXT NOT NULL DEFAULT 'none';`,
  },
  '20260103120000_later': { up: 'DROP TABLE marks;' },
}
const LABEL = '20260102120000_label'
const SEED = { notes: [{ id: 'n1' }, { id: 'n2' }], marks: [{ note_id: 'n1', order: 1 }] }

describe('tryMigration', () => {
  it('takes seeded rows through one migration and back, and none after it', async () => {
    await withMigrations(MIGRATIONS, (directory) =>
      tryMigration(directory, LABEL, SEED, async (trial) => {
        assert.deepEqual(await trial.rows('SELECT * FROM notes ORDER BY id'), SEED.notes)
        await trial.up()
        assert.deepEqual(await trial.rows(`SELECT label FROM notes WHERE id = 'n1'`), [
          { label: 'none' },
        ])
        assert.deepEqual(await trial.counts(['marks', 'notes']), { marks: 1, notes: 2 })
        await trial.down()
        assert.deepEqual(await trial.rows('SELECT * FROM notes ORDER BY id'), SEED.notes)
        await trial.holds()
      }),
    )
  })

  it('takes rows in any order, and none that refer to a row not seeded', async () => {
    let marks = [{ note_id: 'n1', order: 1 }]
    await withMigrations(MIGRATIONS, async (directory) => {
      await tryMigration(directory, LABEL, { marks, notes: [{ id: 'n1' }] }, (trial) =>
        trial.holds(),
      )
      await assert.rejects(tryMigration(directory, LABEL, { marks }, async () => {}))
    })
  })

  it('does not hold with a reference that finds no row, or the foreign keys left off', async () => {
    await withMigrations(MIGRATIONS, (directory) =>
      tryMigration(directory, LABEL, SEED, async (trial) => {
        await trial.database.executeScript('PRAGMA foreign_keys = OFF;')
        await assert.rejects(trial.holds())
        await trial.database.executeScript('DELETE FROM notes; PRAGMA foreign_keys = ON;')
        await assert.rejects(trial.holds())
      }),
    )
  })

  it('refuses a migration the folder does not have', async () => {
    await assert.rejects(
      withMigrations(MIGRATIONS, (directory) =>
        tryMigration(directory, '20260109120000_none', {}, async () => {}),
      ),
      /20260109120000_none: no such migration/,
    )
  })
})
