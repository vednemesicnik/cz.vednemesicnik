import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Database } from 'remix/data-table'

import { databasePath, migrateDatabase, openDatabase } from '../data/database.server.ts'
import { createSeedState } from '../data/fixtures.server.ts'
import { prepareDatabase } from '../data/seed.server.ts'
import { sweepExpiredSessions } from '../data/session-storage.server.ts'

let shared: Database | null = null

/**
 * The one connection the process runs on, opened on first use, so that importing this file opens
 * nothing. Its tables are there once `prepareDefaultDatabase` has settled.
 */
export function defaultDatabase(): Database {
  if (shared === null) {
    let path = databasePath(process.env)
    // A fresh checkout has no `db/fakturace.sqlite`, and a volume may have no folder for it.
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    shared = openDatabase(path).database
  }
  return shared
}

/**
 * Migrates the database, gives an empty one its first data and drops the sessions that are over.
 * Awaited before the first request and before any background work.
 *
 * Made-up invoices go into an empty database only outside production: in the association's books
 * nobody could tell them from the real ones.
 */
export async function prepareDefaultDatabase(): Promise<void> {
  let database = defaultDatabase()
  await migrateDatabase(database)
  await prepareDatabase(database, process.env.NODE_ENV === 'production' ? null : createSeedState())
  await sweepExpiredSessions(database, Temporal.Now.instant())
}
