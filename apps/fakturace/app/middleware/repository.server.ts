import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { createContextKey, type Middleware } from 'remix/router'

import { createSeedState } from '../data/fixtures.server.ts'
import type { InvoiceRepository } from '../data/invoice-repository.ts'
import {
  createSqliteInvoiceRepository,
  openInvoiceDatabase,
} from '../data/sqlite-invoice-repository.server.ts'

/**
 * Read with `context.get(Repository)`, or the `context.repository` shorthand.
 *
 * No default value on purpose: reading it before `loadRepository()` has run should
 * fail loudly rather than hand back a second, empty store.
 */
export const Repository = createContextKey<InvoiceRepository>()

/** Alongside `tmp/` for the sessions, and already covered by `.gitignore`. */
const DEFAULT_DATABASE_PATH = './db/fakturace.sqlite'

let sharedDatabase: DatabaseSync | null = null

/**
 * The one connection the process runs on, opened on first use.
 *
 * Exported because the nightly backup needs the **connection**, not the repository:
 * SQLite's online backup copies a live database without blocking writes, and pointing it
 * at the same handle everything else uses is what makes the copy consistent with what the
 * app is doing at that moment. Opening a second one to read the same file would be a
 * second set of WAL semantics to be right about for no gain.
 */
export function defaultDatabase(): DatabaseSync {
  if (sharedDatabase === null) {
    let location = process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH

    // Created rather than required, because a fresh checkout has no `db/` and the
    // alternative is a first run that dies on `SQLITE_CANTOPEN` with nothing to
    // suggest `mkdir`.
    if (location !== ':memory:') mkdirSync(dirname(location), { recursive: true })

    sharedDatabase = openInvoiceDatabase(location)
  }

  return sharedDatabase
}

/**
 * The store the app runs on when a caller passes nothing.
 *
 * SQLite, so that the app stops forgetting on restart.
 *
 * **The fixtures are seeded only outside production.** A new production database
 * starts empty apart from its settings row; dummy invoices turning up in the real
 * books because somebody deployed against an empty file is not a mistake worth
 * leaving available. Either way an existing file is left exactly as it is.
 */
function createDefaultRepository(): InvoiceRepository {
  return createSqliteInvoiceRepository(
    defaultDatabase(),
    process.env.NODE_ENV === 'production' ? null : createSeedState(),
  )
}

let shared: InvoiceRepository | null = null

/**
 * The one store the process runs on, built on first use.
 *
 * Memoised rather than module-level so that importing this file — which a test may do
 * only to reach `loadRepository` — does not open a database handle as a side effect.
 *
 * Exported because the request path is no longer the only thing that needs it: the
 * recurrence scheduler in `app/scheduler.server.ts` writes invoices with no request in
 * sight, and it must write them into the same database the pages read from.
 */
export function defaultRepository(): InvoiceRepository {
  shared ??= createDefaultRepository()
  return shared
}

/**
 * Puts the invoice store on the request context.
 *
 * The instance is created once per process, not per request: the connection and the
 * number ledger behind it are process-wide, and one per request would open a
 * database handle for every page view. Passing an explicit repository is how tests
 * get an isolated one.
 *
 * The return type declares the context entry it provides, which is what lets
 * `context.get(Repository)` type as non-optional downstream.
 */
export function loadRepository(
  repository: InvoiceRepository = defaultRepository(),
): Middleware<{ key: typeof Repository; property: 'repository'; value: InvoiceRepository }> {
  return (context, next) => {
    context.set(Repository, repository)
    return next()
  }
}
