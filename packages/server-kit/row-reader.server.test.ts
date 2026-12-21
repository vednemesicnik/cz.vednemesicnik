import { column, table } from 'remix/data-table'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { openDatabase } from './database.server.ts'
import { readRow, readTableRows, RowShapeError } from './row-reader.server.ts'

const AT = '2026-12-21T09:00:00.000Z'

const notes = table({
  name: 'notes',
  columns: {
    id: column.text(),
    is_open: column.boolean(),
    kind: column.enum(['idea', 'task'] as const),
    position: column.integer(),
    removed_at: column.text().nullable(),
  },
})

const NOTE = { id: 'n1', is_open: 1, kind: 'idea', position: 2, removed_at: null }

/* The message of the error `run` fails with, which has to be about the row's shape. */
function refusal(run: () => unknown): string {
  try {
    run()
  } catch (error) {
    assert.ok(error instanceof RowShapeError)
    return error.message
  }
  return 'nothing refused'
}

describe('readRow', () => {
  it('reads each column by the conventions', () => {
    let row = readRow('notes', { ...NOTE, at: AT })
    assert.equal(row.text('id'), 'n1')
    assert.equal(row.bool('is_open'), true)
    assert.equal(row.oneOf('kind', ['idea', 'task']), 'idea')
    assert.equal(row.integer('position'), 2)
    assert.deepEqual(row.stamp('at'), Temporal.Instant.from(AT))
  })

  it('gives null for NULL only where it is asked for', () => {
    let row = readRow('notes', { at: null, count: null, name: null })
    assert.equal(row.optionalText('name'), null)
    assert.equal(row.optionalInteger('count'), null)
    assert.equal(row.optionalStamp('at'), null)
    assert.equal(
      refusal(() => row.text('name')),
      'notes.name: expected text, got NULL',
    )
  })

  it('names the column that is missing, an optional one too', () => {
    let row = readRow('notes', NOTE)
    assert.equal(
      refusal(() => row.text('label')),
      'notes.label: no such column',
    )
    assert.equal(
      refusal(() => row.optionalText('label')),
      'notes.label: no such column',
    )
  })

  it('names the column that holds something else, without its value', () => {
    let row = readRow('notes', { at: 'yesterday', count: 1.5, is_open: 2, kind: 'secret', name: 7 })
    assert.equal(
      refusal(() => row.text('name')),
      'notes.name: expected text, got number',
    )
    assert.equal(
      refusal(() => row.integer('count')),
      'notes.count: expected an integer, got number',
    )
    assert.equal(
      refusal(() => row.bool('is_open')),
      'notes.is_open: expected 0 or 1, got number',
    )
    assert.equal(
      refusal(() => row.oneOf('kind', ['idea', 'task'])),
      'notes.kind: expected idea | task, got string',
    )
    assert.equal(
      refusal(() => row.stamp('at')),
      'notes.at: expected a stamp, got string',
    )
    for (let at of ['2026-12-21T09:00:00Z', '2026-12-21T10:00:00.000+01:00']) {
      assert.equal(
        refusal(() => readRow('notes', { at }).stamp('at')),
        'notes.at: expected a stamp, got string',
      )
    }
  })
})

describe('readTableRows', () => {
  it('gives the rows the table’s query builder gives', async () => {
    let { close, database } = openDatabase(':memory:')
    try {
      await database.executeScript(`
        CREATE TABLE notes (
          id TEXT PRIMARY KEY NOT NULL, is_open INTEGER NOT NULL, kind TEXT NOT NULL,
          position INTEGER NOT NULL, removed_at TEXT
        ) STRICT;
      `)
      await database.create(notes, {
        id: 'n1',
        is_open: false,
        kind: 'task',
        position: 1,
        removed_at: AT,
      })
      await database.create(notes, {
        id: 'n2',
        is_open: true,
        kind: 'idea',
        position: 1,
        removed_at: null,
      })

      let raw = await database.exec('SELECT * FROM notes ORDER BY position, rowid')

      assert.deepEqual(
        readTableRows(notes, raw),
        (await database.findMany(notes, { orderBy: ['id', 'asc'] })).map((row) => ({ ...row })),
      )
    } finally {
      await close()
    }
  })

  it('names the column a row lacks or holds wrong', () => {
    let { kind: _, ...withoutKind } = NOTE
    assert.equal(
      refusal(() => readTableRows(notes, { rows: [withoutKind] })),
      'notes.kind: no such column',
    )
    let { removed_at: __, ...withoutOptional } = NOTE
    assert.equal(
      refusal(() => readTableRows(notes, { rows: [withoutOptional] })),
      'notes.removed_at: no such column',
    )
    assert.equal(
      refusal(() => readTableRows(notes, { rows: [{ ...NOTE, position: null }] })),
      'notes.position: expected an integer, got NULL',
    )
  })
})
