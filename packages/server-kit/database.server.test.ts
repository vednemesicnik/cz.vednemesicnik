import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { type Database, type DataManipulationResult, sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import {
  eraseDeletedRows,
  databasePath,
  migrateDatabase,
  observeWrites,
  oneAtATime,
  openDatabase,
} from './database.server.ts'
import { withMigrations } from './fixtures/migrations-folder.ts'
import { readRow } from './row-reader.server.ts'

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

  it('leaves nothing of a deleted row in the files of an app that erases', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'server-kit-erasing-'))
    let { close, database } = openDatabase(join(directory, 'app.sqlite'), {
      isErasingDeleted: true,
    })
    let isInFiles = async () => {
      for (let name of await readdir(directory)) {
        if ((await readFile(join(directory, name))).includes('Květná 12')) return true
      }
      return false
    }

    try {
      await database.exec(sql`CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)`)
      await database.exec(sql`INSERT INTO notes (text) VALUES ('Květná 12'), ('jiný řádek')`)
      await eraseDeletedRows(database)
      assert.equal(await isInFiles(), true)

      await database.exec(sql`DELETE FROM notes WHERE text = 'Květná 12'`)
      await eraseDeletedRows(database)
      assert.equal(await isInFiles(), false)
    } finally {
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })

  it('leaves nothing of rows its pages have moved, and keeps the others’ rowids', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'server-kit-moved-'))
    let path = join(directory, 'app.sqlite')
    let { close, database } = openDatabase(path, { isErasingDeleted: true })
    let rowids = async () =>
      (await database.exec(sql`SELECT rowid, id FROM notes ORDER BY rowid`)).rows

    try {
      await database.exec(sql`CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, text TEXT)`)
      await database.exec(sql`CREATE INDEX notes_text ON notes (text)`)
      for (let index = 0; index < 600; index += 1) {
        let id = createHash('sha256').update(String(index)).digest('hex')
        let text = `${id.slice(0, 4 + (index % 30))} ${index % 5 === 0 ? 'zůstává' : 'Květná 12'}`
        await database.exec(sql`INSERT INTO notes (id, text) VALUES (${id}, ${text})`)
      }
      await database.exec(sql`DELETE FROM notes WHERE text LIKE '%Květná 12'`)
      let before = await rowids()
      assert.equal(await eraseDeletedRows(database), true)
      assert.equal((await readFile(path)).includes('Květná 12'), false)
      assert.deepEqual(await rowids(), before)
    } finally {
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })

  it('says when somebody else’s read kept the write-ahead log', async (testContext) => {
    let directory = await mkdtemp(join(tmpdir(), 'server-kit-busy-'))
    let path = join(directory, 'app.sqlite')
    let { close, database } = openDatabase(path, { isErasingDeleted: true })
    let reader = new DatabaseSync(path)
    let warnings = testContext.mock.method(console, 'warn', () => {})

    try {
      await database.exec(sql`CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT)`)
      reader.exec('BEGIN')
      reader.prepare('SELECT * FROM notes').all()
      await database.exec(sql`INSERT INTO notes (text) VALUES ('Květná 12')`)
      await database.exec(sql`PRAGMA busy_timeout = 1`)
      assert.equal(await eraseDeletedRows(database), false)
      assert.equal(warnings.mock.calls.length, 1)

      reader.exec('COMMIT')
      assert.equal(await eraseDeletedRows(database), true)
    } finally {
      reader.close()
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })
})

/** What a query of `sqlite_master` names. */
function namesOf(result: DataManipulationResult): string[] {
  return (result.rows ?? []).map((row) => readRow('sqlite_master', row).text('name'))
}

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

      assert.ok(namesOf(first).includes('notes'))
      assert.ok(namesOf(first).includes('data_table_migrations'))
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
      assert.ok(namesOf(tables).includes('data_table_migrations'))
    } finally {
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })

  it('refuses a database a later version has migrated, until that migration is reverted', async () => {
    let notes = { down: 'DROP TABLE notes;', up: 'CREATE TABLE notes (id TEXT PRIMARY KEY);' }
    let labels = { down: 'DROP TABLE labels;', up: 'CREATE TABLE labels (id TEXT PRIMARY KEY);' }
    let older = { '20260101120000_notes': notes }
    let newer = { ...older, '20260102120000_labels': labels }
    let { close, database } = openDatabase(':memory:')

    try {
      await withMigrations(newer, (directory) => migrateDatabase(database, directory))
      await withMigrations(older, async (directory) => {
        await assert.rejects(migrateDatabase(database, directory), /20260102120000_labels/)
      })

      await withMigrations(newer, async (directory) => {
        let migrations = await loadMigrations(directory)
        await database.migrate(migrations, { direction: 'down', to: '20260102120000_labels' })
      })
      await withMigrations(older, (directory) => migrateDatabase(database, directory))
      let tables = await database.exec(sql`SELECT name FROM sqlite_master`)
      assert.ok(namesOf(tables).includes('notes'))
      assert.ok(!namesOf(tables).includes('labels'))
    } finally {
      await close()
    }
  })
})

/** A database in memory with one table to write to. */
async function notesDatabase() {
  let opened = openDatabase(':memory:')
  await opened.database.exec(sql`CREATE TABLE notes (body TEXT NOT NULL)`)
  return opened
}

/** Two inserts in one transaction, so the transaction stays open across an `await`. */
function writeTwo(database: Database, body: string) {
  return database.transaction(async (transaction) => {
    await transaction.exec(sql`INSERT INTO notes (body) VALUES (${body})`)
    await transaction.exec(sql`INSERT INTO notes (body) VALUES (${body})`)
  })
}

async function bodies(database: Database): Promise<string[]> {
  let result = await database.exec(sql`SELECT body FROM notes ORDER BY rowid`)
  return (result.rows ?? []).map((row) => readRow('notes', row).text('body'))
}

describe('oneAtATime', () => {
  it('is needed: a second transaction started in the same tick fails without it', async () => {
    let { close, database } = await notesDatabase()

    try {
      let outcomes = await Promise.allSettled([
        writeTwo(database, 'first'),
        writeTwo(database, 'second'),
      ])
      assert.equal(outcomes[1]?.status, 'rejected')
      assert.match(String((outcomes[1] as PromiseRejectedResult).reason), /within a transaction/)
    } finally {
      await close()
    }
  })

  it('commits two transactions started in the same tick, one after the other', async () => {
    let { close, database } = await notesDatabase()

    try {
      await Promise.all([
        oneAtATime(database, () => writeTwo(database, 'first')),
        oneAtATime(database, () => writeTwo(database, 'second')),
      ])
      assert.deepEqual(await bodies(database), ['first', 'first', 'second', 'second'])
    } finally {
      await close()
    }
  })

  it('runs the next write after one that failed', async () => {
    let { close, database } = await notesDatabase()

    try {
      let failed = oneAtATime(database, () => Promise.reject(new Error('refused')))
      let next = oneAtATime(database, () => writeTwo(database, 'next'))
      await assert.rejects(failed, /refused/)
      await next
      assert.deepEqual(await bodies(database), ['next', 'next'])
    } finally {
      await close()
    }
  })

  it('keeps one queue per database, so a held write on one holds none on another', async () => {
    let one = await notesDatabase()
    let other = await notesDatabase()
    let release = () => {}
    let held = new Promise<void>((resolve) => {
      release = resolve
    })

    try {
      let holding = oneAtATime(one.database, () => held)
      await oneAtATime(other.database, () => writeTwo(other.database, 'other'))
      assert.deepEqual(await bodies(other.database), ['other', 'other'])
      release()
      await holding
    } finally {
      await one.close()
      await other.close()
    }
  })
})

describe('observeWrites', () => {
  it('tells how long each write of that database waited, until it is stopped', async () => {
    let one = await notesDatabase()
    let other = await notesDatabase()
    let waits: number[] = []
    let hold = () => new Promise((resolve) => setTimeout(resolve, 50))

    try {
      let stop = observeWrites(one.database, (waited) => waits.push(waited))
      await Promise.all([
        oneAtATime(one.database, hold),
        oneAtATime(one.database, () => writeTwo(one.database, 'waited')),
        oneAtATime(other.database, () => writeTwo(other.database, 'elsewhere')),
      ])
      assert.equal(waits.length, 2)
      assert.ok((waits[1] ?? 0) >= 49, `the second write waited ${waits[1]} ms`)
      assert.ok((waits[0] ?? 0) < (waits[1] ?? 0))
      stop()
      await oneAtATime(one.database, () => writeTwo(one.database, 'unseen'))
      assert.equal(waits.length, 2)
    } finally {
      await one.close()
      await other.close()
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
