import { DatabaseSync } from 'node:sqlite'
import { parseArgs } from 'node:util'
import type { DatabaseMigrateOptions } from 'remix/data-table/migrations'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { createSqliteDatabase } from 'remix/data-table/sqlite'

import { MIGRATIONS_DIRECTORY } from '../app/data/migrations.server.ts'

/**
 * The migrations from a terminal: `status`, `up`, `down`, and a plan you can read first.
 *
 * The app applies pending migrations itself when it opens the database, so `up` is
 * rarely the reason to run this — it is here for the three things a running app must
 * never do to itself. Rolling back is a decision, not a startup step. A dry run is for
 * reading the SQL before it touches a file holding real invoices. And `status` answers
 * the question you actually have at three in the afternoon, which is whether the
 * database in front of you is the one this checkout expects.
 *
 * This is the asynchronous `Database` from `remix/data-table`, reading the same directories
 * `app/data/migrations.server.ts` reads synchronously on open. Same files, same journal,
 * same checksums — the sync path exists only because `openInvoiceDatabase` cannot await.
 *
 *   node ./db/migrate.ts status
 *   node ./db/migrate.ts up --dry-run
 *   node ./db/migrate.ts up --to 20260801000000
 *   node ./db/migrate.ts down --step 1
 */

const DEFAULT_DATABASE_PATH = './db/fakturace.sqlite'

let { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    'dry-run': { type: 'boolean' },
    step: { type: 'string' },
    to: { type: 'string' },
  },
})

let command = positionals[0] ?? 'status'

if (command !== 'status' && command !== 'up' && command !== 'down') {
  console.error(`Unknown command "${command}". Expected status, up or down.`)
  process.exit(1)
}

let location = process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH
let connection = new DatabaseSync(location)

// The same two the app opens with. `foreign_keys` matters to `down` in particular: the
// initial rollback drops parents and children, and the order it drops them in is only
// correct because the constraints are being enforced. `createSqliteDatabase` can be handed
// a filename instead, but its own settings reach `foreign_keys` and not the journal mode —
// so the connection is opened here, where both can be said.
connection.exec('PRAGMA journal_mode = WAL')
connection.exec('PRAGMA foreign_keys = ON')

let database = createSqliteDatabase(connection)
let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)

// `to` and `step` are mutually exclusive in `migrate`, and its own type says so — hence
// the branch rather than one object with both spread in optionally. Passing both is
// refused here rather than left to `migrate`, so the message names the flags typed.
if (values.to !== undefined && values.step !== undefined) {
  console.error('Cannot combine --to and --step in the same run.')
  process.exit(1)
}

let dryRun = values['dry-run'] === true

let options: DatabaseMigrateOptions =
  values.to !== undefined
    ? { dryRun, to: values.to }
    : values.step !== undefined
      ? { dryRun, step: Number(values.step) }
      : { dryRun }

try {
  if (command === 'status') {
    let entries = await database.migrationStatus(migrations)

    for (let entry of entries) {
      let applied = entry.appliedAt === undefined ? '' : ` (${entry.appliedAt.toISOString()})`
      console.log(`${entry.status.padEnd(8)} ${entry.id}_${entry.name}${applied}`)
    }

    // `drifted` is a migration that changed under an applied checksum; `missing` is one
    // whose directory is gone while the journal still records it. Either way the database
    // in front of you is not the one this checkout describes, which is the question this
    // command exists to answer — so neither is worth a zero exit.
    let isUnusable = entries.some(
      (entry) => entry.status === 'drifted' || entry.status === 'missing',
    )
    if (isUnusable) process.exit(1)
  } else {
    let result =
      command === 'up'
        ? await database.migrate(migrations, options)
        : await database.migrate(migrations, { ...options, direction: 'down' })

    if (dryRun) {
      for (let script of result.sql) console.log(script)
    } else {
      let touched = command === 'up' ? result.applied : result.reverted

      if (touched.length === 0) {
        console.log(command === 'up' ? 'Nothing to apply.' : 'Nothing to roll back.')
      }

      for (let entry of touched) console.log(`${command} ${entry.id}_${entry.name}`)
    }
  }
} finally {
  connection.close()
}
