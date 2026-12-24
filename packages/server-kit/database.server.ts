import { DatabaseSync } from 'node:sqlite'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { createSqliteDatabase } from 'remix/data-table/sqlite'

import type { Environment } from './environment.ts'

/** A database and the connection under it, which the app owns and closes. */
export type OpenDatabase = {
  close(): Promise<void>
  database: Database
}

export type OpenDatabaseOptions = {
  /**
   * Overwrites a deleted row in the file with zeros (`secure_delete`), for an app that promises
   * when it deletes somebody's data. SQLite otherwise leaves the row in the file's free pages,
   * where a copy of the file taken later still holds it. The write-ahead log keeps older pages of
   * its own until `eraseDeletedRows`.
   */
  isErasingDeleted?: boolean
}

/**
 * Opens an app's SQLite database.
 *
 * The connection is opened here rather than handed to `createSqliteDatabase` as a filename,
 * because its config sets `foreign_keys` but not the journal mode, and WAL is what lets a
 * background job's writes and the pages' reads overlap. A supplied connection gets none of the
 * config's settings, so all three are said here:
 *   - `foreign_keys`, because SQLite leaves it off and every reference in the schema is meant
 *     to hold,
 *   - `busy_timeout`, because `node:sqlite` defaults to 0 and a write that meets a lock would
 *     fail at once instead of waiting; 5 s is the value the config-backed database uses.
 */
export function openDatabase(path: string, options: OpenDatabaseOptions = {}): OpenDatabase {
  let connection = new DatabaseSync(path)
  connection.exec('PRAGMA journal_mode = WAL')
  connection.exec('PRAGMA foreign_keys = ON')
  connection.exec('PRAGMA busy_timeout = 5000')
  if (options.isErasingDeleted === true) connection.exec('PRAGMA secure_delete = ON')

  let database = createSqliteDatabase(connection)

  return {
    async close() {
      // Closing the data-table database leaves a supplied connection open by design.
      await database.close()
      connection.close()
    },
    database,
  }
}

/*
 * An app's one SQLite connection runs one transaction at a time: a second `BEGIN` while another
 * transaction waits on an `await` fails with _cannot start a transaction within a transaction_,
 * and a lone write in the meantime joins that transaction and rolls back with it. One process
 * holds the database, so a chain of promises is the whole of the lock, one chain per database:
 * the apps the host runs side by side never wait on each other.
 */
const queues = new WeakMap<Database, Promise<unknown>>()

/** Told how long a write waited for its turn, in the async context of whoever asked for the write. */
export type WriteObserver = (waitedMilliseconds: number) => void

const observers = new WeakMap<Database, Set<WriteObserver>>()

/**
 * Tells `observer` of every write on `database` from now on, as its turn comes.
 *
 * @returns Stops telling it.
 */
export function observeWrites(database: Database, observer: WriteObserver): () => void {
  let watching = observers.get(database) ?? new Set()
  observers.set(database, watching)
  watching.add(observer)
  return () => watching.delete(observer)
}

/** `run`, telling the observers first how long it waited; `run` itself while there are none. */
function observed<T>(database: Database, run: () => Promise<T>): () => Promise<T> {
  let watching = observers.get(database)
  if (watching === undefined || watching.size === 0) return run
  let askedAt = performance.now()
  return () => {
    let waited = performance.now() - askedAt
    for (let observer of watching) observer(waited)
    return run()
  }
}

/**
 * Runs `run` once every write queued on `database` before it has settled.
 *
 * Every transaction and every write of an app goes through here, keyed by the database the app
 * opened, never by a transaction's handle. A run waits on nothing but that database: one that
 * waits on another call of this, or on a network call, holds every writer of the app, and the
 * first case forever.
 */
export function oneAtATime<T>(database: Database, run: () => Promise<T>): Promise<T> {
  let turn = observed(database, run)
  let current = (queues.get(database) ?? Promise.resolve()).then(turn, turn)
  queues.set(
    database,
    current.catch(() => undefined),
  )
  return current
}

/**
 * Leaves nothing of the rows deleted before in the database's files. Call it inside `oneAtATime`,
 * after the transaction that deleted.
 *
 * `secure_delete` overwrites a deleted row, but not the copies SQLite leaves behind when it moves
 * rows between pages, so the file is written anew and the write-ahead log emptied into it. The
 * rowids stay as they were, since every table has a key of its own (`docs/migrations.md`).
 *
 * The rows are deleted already, so a failure is logged rather than thrown. An app that promises the
 * deletion calls this again on a schedule, and reports there that something is still left.
 *
 * @returns Whether nothing is left.
 */
export async function eraseDeletedRows(database: Database): Promise<boolean> {
  let isErased = true
  try {
    await database.exec(sql`VACUUM`)
  } catch (error) {
    console.warn('[database] the file could not be written anew:', error)
    isErased = false
  }
  try {
    let result = await database.exec(sql`PRAGMA wal_checkpoint(TRUNCATE)`)
    if (result.rows?.[0]?.['busy'] === 1) {
      console.warn('[database] the write-ahead log is in use and was not emptied')
      isErased = false
    }
  } catch (error) {
    console.warn('[database] the write-ahead log was not emptied:', error)
    isErased = false
  }
  return isErased
}

/**
 * Applies every pending migration in `directory`, in id order, in one batch.
 *
 * An app calls it before its first request, so no request meets an old schema. The run also
 * creates the journal, which is what `remix db status` reads. Only subdirectories are
 * migrations, so a folder holding nothing but `.gitkeep` migrates nothing.
 *
 * It rejects a database that a later version of the app has migrated, so an older image does not
 * start until those migrations are reverted (log 0201, `docs/migrations.md`).
 */
export async function migrateDatabase(database: Database, directory: string): Promise<void> {
  let migrations = await loadMigrations(directory)
  await database.migrate(migrations)
}

/**
 * The app's SQLite file: `DATABASE_PATH`, or `fallback`, the same default the app's `remix.json`
 * gives `remix db`, so the CLI and the running app open one file.
 */
export function databasePath(environment: Environment, fallback: string): string {
  let configured = environment.DATABASE_PATH
  return configured === undefined || configured === '' ? fallback : configured
}
