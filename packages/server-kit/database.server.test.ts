import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { databasePath, migrateDatabase, openDatabase } from './database.server.ts'

describe('openDatabase', () => {
  it('turns foreign keys on and waits on a lock instead of failing', async () => {
    let { close, database } = openDatabase(':memory:')

    try {
      let foreignKeys = await database.exec(sql`PRAGMA foreign_keys`)
      let busyTimeout = await database.exec(sql`PRAGMA busy_timeout`)
      assert.deepEqual(foreignKeys.rows, [{ foreign_keys: 1 }])
      assert.deepEqual(busyTimeout.rows, [{ timeout: 5000 }])
    } finally {
      await close()
    }
  })
})

describe('migrateDatabase', () => {
  it('applies the folder’s migrations once, ignoring a file beside them', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'server-kit-migrations-'))
    await writeFile(join(directory, '.gitkeep'), '')
    await mkdir(join(directory, '20260101120000_notes'))
    await writeFile(
      join(directory, '20260101120000_notes', 'up.sql'),
      'CREATE TABLE notes (id INTEGER PRIMARY KEY);',
    )
    await writeFile(join(directory, '20260101120000_notes', 'down.sql'), 'DROP TABLE notes;')
    let { close, database } = openDatabase(':memory:')

    try {
      await migrateDatabase(database, directory)
      let first = await database.exec(sql`SELECT name FROM sqlite_master ORDER BY name`)
      await migrateDatabase(database, directory)
      let second = await database.exec(sql`SELECT name FROM sqlite_master ORDER BY name`)

      assert.ok(first.rows?.some((row) => row.name === 'notes'))
      assert.ok(first.rows?.some((row) => row.name === 'data_table_migrations'))
      assert.deepEqual(second.rows, first.rows)
    } finally {
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })

  it('writes the journal from a folder with no migration yet', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'server-kit-migrations-'))
    await writeFile(join(directory, '.gitkeep'), '')
    let { close, database } = openDatabase(':memory:')

    try {
      await migrateDatabase(database, directory)
      let tables = await database.exec(sql`SELECT name FROM sqlite_master`)
      assert.ok(tables.rows?.some((row) => row.name === 'data_table_migrations'))
    } finally {
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })
})

describe('databasePath', () => {
  it('takes DATABASE_PATH, or the app’s default when it is missing or empty', () => {
    assert.equal(
      databasePath({ DATABASE_PATH: '/data/app.sqlite' }, './db/app.sqlite'),
      '/data/app.sqlite',
    )
    assert.equal(databasePath({ DATABASE_PATH: '' }, './db/app.sqlite'), './db/app.sqlite')
    assert.equal(databasePath({}, './db/app.sqlite'), './db/app.sqlite')
  })
})
