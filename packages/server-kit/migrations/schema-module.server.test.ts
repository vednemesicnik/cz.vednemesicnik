import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { withMigrations } from '../fixtures/migrations-folder.ts'
import { schemaModule } from './schema-module.server.ts'

function moduleOf(up: string): Promise<string> {
  return withMigrations({ '20260101120000_schema': { up } }, schemaModule)
}

describe('schemaModule', () => {
  it('describes every table, its nullable columns, booleans, lists and keys', async () => {
    let written = await moduleOf(`
      CREATE TABLE source_answers (
        email TEXT NOT NULL,
        source TEXT NOT NULL,
        PRIMARY KEY (source, email)
      ) STRICT;
      CREATE TABLE notes (
        id TEXT PRIMARY KEY NOT NULL,
        -- Not a list: CHECK (label IN ('a', 'b'))
        label TEXT,
        "keeps_content" INTEGER NOT NULL DEFAULT 0 CHECK ( keeps_content IN (0,1) ),
        position INTEGER NOT NULL CHECK (position IN (1, 2)),
        kind TEXT CHECK (kind IN ('idea', 'it''s (a) task')),
        paid_at TEXT CHECK (paid_at IS NULL OR label IN ('x'))
      ) STRICT;
      CREATE INDEX notes_label ON notes (label);
    `)

    assert.equal(
      written,
      `/* Written by \`pnpm db:types\` from the migrations in db/migrations, never by hand. */
import { column, table, type TableRow } from 'remix/data-table'

export const notes = table({
  name: 'notes',
  columns: {
    id: column.text(),
    label: column.text().nullable(),
    keeps_content: column.boolean(),
    position: column.integer(),
    kind: column.enum(['idea', "it's (a) task"] as const).nullable(),
    paid_at: column.text().nullable(),
  },
})

export type NotesRow = TableRow<typeof notes>

export const sourceAnswers = table({
  name: 'source_answers',
  columns: {
    email: column.text(),
    source: column.text(),
  },
  primaryKey: ['source', 'email'],
})

export type SourceAnswersRow = TableRow<typeof sourceAnswers>
`,
    )
  })

  it('breaks a list that does not fit a line as oxfmt does', async () => {
    let values = ['invitation', 'reminder', 'cancellation', 'confirmation', 'vote-confirmation']
    let list = values.map((value) => `'${value}'`).join(', ')
    let written = await moduleOf(
      `CREATE TABLE notices (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK (kind IN (${list}, 'moved-meeting'))) STRICT;`,
    )

    assert.ok(
      written.includes(`    kind: column.enum([
      'invitation',
      'reminder',
      'cancellation',
      'confirmation',
      'vote-confirmation',
      'moved-meeting',
    ] as const),
`),
    )
  })

  it('breaks an optional list at its calls while the list fits a line', async () => {
    let written = await moduleOf(
      `CREATE TABLE rounds (id TEXT PRIMARY KEY NOT NULL, outcome TEXT CHECK (outcome IN ('confirmed', 'active', 'left', 'dropped', 'returned'))) STRICT;`,
    )

    assert.ok(
      written.includes(`    outcome: column
      .enum(['confirmed', 'active', 'left', 'dropped', 'returned'] as const)
      .nullable(),
`),
    )
  })

  it('refuses a table without a primary key, which data-table cannot describe', async () => {
    await assert.rejects(
      moduleOf('CREATE TABLE marks (note TEXT) STRICT;'),
      /marks: a table without/,
    )
  })

  it('describes a number with a fraction and bytes, and imports what the bytes need', async () => {
    let written = await moduleOf(`
      CREATE TABLE files (
        id TEXT PRIMARY KEY NOT NULL,
        body BLOB NOT NULL,
        thumbnail BLOB,
        hours REAL NOT NULL,
        rate REAL
      ) STRICT;
    `)

    assert.equal(
      written,
      `/* Written by \`pnpm db:types\` from the migrations in db/migrations, never by hand. */
import { column, table, type ColumnBuilder, type TableRow } from 'remix/data-table'

export const files = table({
  name: 'files',
  columns: {
    id: column.text(),
    body: column.binary() as ColumnBuilder<Uint8Array>,
    thumbnail: (column.binary() as ColumnBuilder<Uint8Array>).nullable(),
    hours: column.decimal(15, 6),
    rate: column.decimal(15, 6).nullable(),
  },
})

export type FilesRow = TableRow<typeof files>
`,
    )
  })

  it('refuses a type the conventions do not use, naming the column', async () => {
    await assert.rejects(
      moduleOf('CREATE TABLE files (id TEXT PRIMARY KEY NOT NULL, body ANY) STRICT;'),
      /files\.body: ANY has no column type here/,
    )
  })
})
