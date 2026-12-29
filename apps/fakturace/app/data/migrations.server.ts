import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

/**
 * The schema's history, applied synchronously.
 *
 * The migrations themselves are plain SQL in `db/migrations/<id>_<name>/up.sql`, in the
 * layout `remix/data-table` defines, and `db/migrate.ts` drives exactly the same files
 * through the runner that ships with it — which is where `status`, `down` and `--dry-run`
 * come from. This module is the second reader of those files, and exists for one reason:
 * the runner is asynchronous all the way down, and `openInvoiceDatabase` is not.
 *
 * Making it asynchronous is not a small change. It is called from the middleware, from
 * the scheduler, and from a contract suite whose repository factory is synchronous in
 * about sixty places — none of which is about migrations. `DatabaseSync` does no real
 * I/O, so the whole apply is a few `exec` calls with nothing to await; writing them out
 * here costs less than making a hundred call sites `await` a promise that was never
 * going to yield.
 *
 * What it must not do is disagree with the runner, or a database migrated by one would
 * look unmigrated to the other. So the journal table, its DDL, the checksum, the batch
 * numbering and the drift message below are all deliberately identical to
 * `@remix-run/data-table`'s, and the tests in `migrations.test.ts` hold them there.
 */

/** `data_table_migrations` is the runner's default, and the default is what it uses. */
const JOURNAL_TABLE = 'data_table_migrations'

/** Byte-for-byte the runner's `ensureMigrationJournal`, so either may create it first. */
const JOURNAL_SCHEMA =
  'create table if not exists ' +
  JOURNAL_TABLE +
  ' (' +
  'id varchar(64) not null primary key, ' +
  'name varchar(255) not null, ' +
  'checksum varchar(128) not null, ' +
  'batch integer not null, ' +
  'applied_at timestamp not null default current_timestamp' +
  ')'

export const MIGRATIONS_DIRECTORY = fileURLToPath(new URL('../../db/migrations', import.meta.url))

const DIRECTORY_NAME = /^(\d{14})_(.+)$/
const TRANSACTION_DIRECTIVE = /^\s*--\s*data-table\/transaction\s*:\s*(auto|required|none)\s*$/i

type TransactionMode = 'auto' | 'none' | 'required'

export type Migration = {
  /** sha256 of `up`, hex — the runner's checksum, so drift is detected identically. */
  checksum: string
  id: string
  name: string
  transaction: TransactionMode
  up: string
}

type JournalRow = { batch: number; checksum: string; id: string }

/**
 * Reads the migration directories in id order.
 *
 * Only `up.sql` is read. `down.sql` is the runner's business, because rolling back is
 * something a person does at a terminal having thought about it — not something the app
 * should be able to do to itself on the way up.
 */
export function readMigrations(directory: string = MIGRATIONS_DIRECTORY): Migration[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      let match = DIRECTORY_NAME.exec(entry.name)

      if (match === null) {
        throw new Error(
          `Invalid migration directory name "${entry.name}". Expected format YYYYMMDDHHmmss_name`,
        )
      }

      let up = readFileSync(join(directory, entry.name, 'up.sql'), 'utf8')

      return {
        checksum: createHash('sha256').update(up).digest('hex'),
        id: match[1]!,
        name: match[2]!,
        transaction: transactionMode(up),
        up,
      }
    })
    .sort((first, second) => first.id.localeCompare(second.id))
}

/**
 * Reads the `-- data-table/transaction: auto|required|none` directive, if there is one.
 *
 * Nothing in this app needs `none` yet — it is for statements SQLite or Postgres refuse
 * to run inside a transaction. It is honoured anyway so that the day one is written, the
 * two readers of these files do not quietly do different things with it.
 */
function transactionMode(sql: string): TransactionMode {
  let found: TransactionMode | undefined

  for (let line of sql.split(/\r?\n/)) {
    let match = TRANSACTION_DIRECTIVE.exec(line.trim())

    if (match === null) continue
    if (found !== undefined) {
      throw new Error('Migration script declares more than one transaction directive')
    }

    found = match[1]!.toLowerCase() as TransactionMode
  }

  return found ?? 'auto'
}

/**
 * Brings a database up to the latest migration, recording each one in the journal.
 *
 * Each migration runs inside a transaction, so one that fails halfway leaves neither
 * half-applied tables nor a journal row claiming it succeeded. SQLite is one of the
 * databases where that actually holds for `CREATE TABLE`, which is why the runner
 * reports `transactionalDdl: true` for it.
 *
 * A file whose journal already names a migration whose SQL has since been edited is
 * refused rather than reconciled. The edit is the bug — a migration that has run
 * somewhere is history, and history is appended to, not rewritten.
 */
export function applyMigrations(database: DatabaseSync, directory?: string): void {
  let migrations = readMigrations(directory)

  database.exec(JOURNAL_SCHEMA)

  let journal = database
    .prepare(`select id, checksum, batch from ${JOURNAL_TABLE}`)
    .all() as unknown as JournalRow[]

  assertNoDrift(migrations, journal)

  let applied = new Set(journal.map((row) => row.id))
  let pending = migrations.filter((migration) => !applied.has(migration.id))

  if (pending.length === 0) return

  // One batch per run, numbered as the runner numbers it, so `down --step` rolls back
  // the same set whichever side applied it.
  let batch = journal.length === 0 ? 1 : Math.max(...journal.map((row) => row.batch)) + 1

  let record = database.prepare(
    `insert into ${JOURNAL_TABLE} (id, name, checksum, batch) values (?, ?, ?, ?)`,
  )

  for (let migration of pending) {
    let wrapped = migration.transaction !== 'none'

    if (wrapped) database.exec('BEGIN')

    try {
      if (migration.up.trim() !== '') database.exec(migration.up)
      record.run(migration.id, migration.name, migration.checksum, batch)

      if (wrapped) database.exec('COMMIT')
    } catch (error) {
      if (wrapped) database.exec('ROLLBACK')
      throw error
    }
  }
}

/** The runner's own wording, so the same file produces the same complaint either way. */
function assertNoDrift(migrations: Migration[], journal: JournalRow[]): void {
  let known = new Map(migrations.map((migration) => [migration.id, migration]))

  for (let row of journal) {
    let migration = known.get(row.id)

    // A journal row with no file is a database migrated by a newer checkout. Left alone
    // on purpose: it is not this checkout's business, and refusing would make rolling
    // back a deployment impossible.
    if (migration === undefined) continue

    if (migration.checksum !== row.checksum) {
      throw new Error(
        `Migration checksum drift detected for "${row.id}" ` +
          `(journal=${row.checksum}, current=${migration.checksum})`,
      )
    }
  }
}
