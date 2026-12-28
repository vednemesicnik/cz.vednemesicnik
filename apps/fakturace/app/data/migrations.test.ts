import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, it } from 'remix/test'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { createSqliteDatabase } from 'remix/data-table/sqlite'

import { applyMigrations, MIGRATIONS_DIRECTORY, readMigrations } from './migrations.server.ts'

/**
 * The point of these is not that migrations run — every other test in the suite would
 * fail if they did not. It is that the two things that run them agree.
 *
 * `openInvoiceDatabase` applies them synchronously because it cannot await; `db/migrate.ts`
 * applies them through the runner that ships with `remix/data-table`. Two readers of one
 * set of files is a standing invitation for them to drift, and the drift would not show
 * up as an error — it would show up as a migration applied twice, or as `status` calling
 * a migrated database pending.
 */

function temporaryDirectory() {
  let path = mkdtempSync(join(tmpdir(), 'migrations-'))
  return { path, [Symbol.dispose]: () => rmSync(path, { force: true, recursive: true }) }
}

/** A migration directory with the given `up.sql`, named so it sorts where asked. */
function writeMigration(directory: string, name: string, up: string): void {
  mkdirSync(join(directory, name), { recursive: true })
  writeFileSync(join(directory, name, 'up.sql'), up)
}

type JournalRow = { batch: number; checksum: string; id: string; name: string }

function journalOf(database: DatabaseSync): JournalRow[] {
  return database
    .prepare('select id, name, checksum, batch from data_table_migrations order by id')
    .all() as unknown as JournalRow[]
}

describe('applying migrations synchronously', () => {
  it('runs each pending migration once and records it', () => {
    using directory = temporaryDirectory()
    writeMigration(directory.path, '20260101000000_first', 'CREATE TABLE a (id TEXT) STRICT;')
    writeMigration(directory.path, '20260101000001_second', 'CREATE TABLE b (id TEXT) STRICT;')

    let database = new DatabaseSync(':memory:')
    applyMigrations(database, directory.path)

    assert.deepEqual(
      journalOf(database).map((row) => `${row.id}_${row.name}`),
      ['20260101000000_first', '20260101000001_second'],
    )

    // The proof that "once" is real: a second pass would re-run `CREATE TABLE` and throw.
    applyMigrations(database, directory.path)
    assert.equal(journalOf(database).length, 2)
  })

  it('applies migrations in id order rather than the order the directory lists them', () => {
    using directory = temporaryDirectory()
    // `b` has to exist before the foreign key naming it can be created, so a run that
    // ignored the ids would fail rather than merely produce a differently ordered journal.
    writeMigration(
      directory.path,
      '20260101000002_child',
      'CREATE TABLE c (b TEXT REFERENCES b (id)) STRICT;',
    )
    writeMigration(
      directory.path,
      '20260101000001_parent',
      'CREATE TABLE b (id TEXT PRIMARY KEY) STRICT;',
    )

    let database = new DatabaseSync(':memory:')
    applyMigrations(database, directory.path)

    assert.deepEqual(
      journalOf(database).map((row) => row.id),
      ['20260101000001', '20260101000002'],
    )
  })

  it('numbers a later run as a new batch, so a rollback undoes one run', () => {
    using directory = temporaryDirectory()
    writeMigration(directory.path, '20260101000000_first', 'CREATE TABLE a (id TEXT) STRICT;')

    let database = new DatabaseSync(':memory:')
    applyMigrations(database, directory.path)

    writeMigration(directory.path, '20260101000001_second', 'CREATE TABLE b (id TEXT) STRICT;')
    applyMigrations(database, directory.path)

    assert.deepEqual(
      journalOf(database).map((row) => row.batch),
      [1, 2],
    )
  })

  it('leaves nothing behind when a migration fails halfway', () => {
    using directory = temporaryDirectory()
    writeMigration(
      directory.path,
      '20260101000000_broken',
      'CREATE TABLE a (id TEXT) STRICT;\nCREATE TABLE a (id TEXT) STRICT;',
    )

    let database = new DatabaseSync(':memory:')
    assert.throws(() => applyMigrations(database, directory.path))

    // Neither the half-made table nor a journal row claiming the migration succeeded.
    assert.equal(journalOf(database).length, 0)
    assert.equal(database.prepare("select 1 from sqlite_master where name = 'a'").get(), undefined)
  })

  /*
   * A migration that has run somewhere is history. Editing its SQL cannot change the
   * database it already ran against, so the only honest response is to refuse — silently
   * carrying on would leave two databases with the same journal and different schemas.
   */
  it('refuses a database whose journal names a migration since edited', () => {
    using directory = temporaryDirectory()
    writeMigration(directory.path, '20260101000000_first', 'CREATE TABLE a (id TEXT) STRICT;')

    let database = new DatabaseSync(':memory:')
    applyMigrations(database, directory.path)

    writeMigration(
      directory.path,
      '20260101000000_first',
      'CREATE TABLE a (id TEXT, extra TEXT) STRICT;',
    )

    assert.throws(
      () => applyMigrations(database, directory.path),
      /Migration checksum drift detected for "20260101000000"/,
    )
  })

  /*
   * A database migrated by a newer checkout, opened by an older one. Refusing would make
   * rolling a deployment back impossible, and the extra migration is not this checkout's
   * to have an opinion about.
   */
  it('leaves a journal row it has no file for alone', () => {
    using directory = temporaryDirectory()
    writeMigration(directory.path, '20260101000000_first', 'CREATE TABLE a (id TEXT) STRICT;')

    let database = new DatabaseSync(':memory:')
    applyMigrations(database, directory.path)
    database
      .prepare('insert into data_table_migrations (id, name, checksum, batch) values (?, ?, ?, ?)')
      .run('20270101000000', 'from_the_future', 'whatever', 9)

    assert.doesNotThrow(() => applyMigrations(database, directory.path))
  })

  it('rejects a directory that is not named for a timestamp', () => {
    using directory = temporaryDirectory()
    writeMigration(directory.path, 'first', 'CREATE TABLE a (id TEXT) STRICT;')

    assert.throws(() => readMigrations(directory.path), /Expected format YYYYMMDDHHmmss_name/)
  })
})

describe('agreeing with the runner in db/migrate.ts', () => {
  /*
   * The one that would hurt. If the checksums differed, the runner would read a database
   * the app had just migrated and call every migration drifted; if the journal table or
   * its columns differed, it would call them all pending and try to apply them again.
   */
  it('writes a journal the runner reads back as applied', async () => {
    let connection = new DatabaseSync(':memory:')
    applyMigrations(connection)

    let database = createSqliteDatabase(connection)
    let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)

    let entries = await database.migrationStatus(migrations)

    assert.ok(entries.length > 0, 'the app ships at least one migration')
    assert.deepEqual(
      entries.map((entry) => entry.status),
      entries.map(() => 'applied'),
    )
  })

  it('reads the same migrations the runner loads, in the same order', async () => {
    let loaded = await loadMigrations(MIGRATIONS_DIRECTORY)

    assert.deepEqual(
      readMigrations().map((migration) => `${migration.id}_${migration.name}`),
      loaded.map((migration) => `${migration.id}_${migration.name}`),
    )
  })

  /*
   * Rolling the initial migration back has to empty the database rather than fail on a
   * foreign key, which is the whole reason its down.sql drops children before parents.
   */
  it('rolls the schema back off a database the app migrated', async () => {
    let connection = new DatabaseSync(':memory:')
    connection.exec('PRAGMA foreign_keys = ON')
    applyMigrations(connection)

    let database = createSqliteDatabase(connection)
    let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)

    await database.migrate(migrations, { direction: 'down' })

    assert.equal(
      connection
        .prepare("select 1 from sqlite_master where type = 'table' and name = 'invoices'")
        .get(),
      undefined,
    )
    assert.deepEqual(
      (await database.migrationStatus(migrations)).map((entry) => entry.status),
      (await database.migrationStatus(migrations)).map(() => 'pending'),
    )
  })
})
