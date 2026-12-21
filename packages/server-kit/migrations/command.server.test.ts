import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { withMigrations } from '../fixtures/migrations-folder.ts'
import { runSchemaCommand } from './command.server.ts'

const FIRST = '20260101120000_notes'
const SECOND = '20260102120000_label'
const MIGRATIONS = {
  [FIRST]: { up: 'CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, label TEXT) STRICT;' },
  [SECOND]: {
    up: 'CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, label TEXT NOT NULL) STRICT;',
  },
}

describe('runSchemaCommand', () => {
  it('writes a rebuild over its draft, then its down.sql, then the schema', async () => {
    await withMigrations(MIGRATIONS, async (directory) => {
      let paths = { migrationsDirectory: directory, schemaFile: join(directory, 'schema.ts') }

      assert.equal(await runSchemaCommand(['rebuild'], paths), join(directory, SECOND, 'up.sql'))
      assert.equal(await runSchemaCommand(['down'], paths), join(directory, SECOND, 'down.sql'))
      assert.equal(await runSchemaCommand(['types'], paths), paths.schemaFile)

      let up = await readFile(join(directory, SECOND, 'up.sql'), 'utf8')
      assert.ok(up.includes('ALTER TABLE notes_new RENAME TO notes;'))
      let down = await readFile(join(directory, SECOND, 'down.sql'), 'utf8')
      assert.ok(down.includes('ALTER TABLE notes_old RENAME TO notes;'))
      assert.ok((await readFile(paths.schemaFile, 'utf8')).includes('label: column.text(),'))
    })
  })

  it('takes the migration named, and leaves a down.sql that is written', async () => {
    await withMigrations(MIGRATIONS, async (directory) => {
      let paths = { migrationsDirectory: directory, schemaFile: join(directory, 'schema.ts') }
      let file = join(directory, FIRST, 'down.sql')

      assert.equal(await runSchemaCommand(['down', FIRST], paths), file)
      await assert.rejects(runSchemaCommand(['down', FIRST], paths), /is written already/)
    })
  })

  it('refuses a command it does not have', async () => {
    let paths = { migrationsDirectory: '', schemaFile: '' }
    await assert.rejects(runSchemaCommand([], paths), /No command: expected types, down or rebuild/)
    await assert.rejects(runSchemaCommand(['up'], paths), /up: expected types, down or rebuild/)
  })
})
