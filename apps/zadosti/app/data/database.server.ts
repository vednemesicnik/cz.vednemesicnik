import { fileURLToPath } from 'node:url'
import {
  databasePath as databasePathOr,
  migrateDatabase as migrateFrom,
  type OpenDatabase,
  openDatabase as openDatabaseAt,
} from '@vednemesicnik/server-kit/database.server.ts'
import type { Database } from 'remix/data-table'

import type { Environment } from '../environment.server.ts'

export type { OpenDatabase } from '@vednemesicnik/server-kit/database.server.ts'

/**
 * The same default `remix.json` gives `remix db`, so `pnpm db:status` and the running app
 * open one file unless `DATABASE_PATH` says otherwise. On Fly.io it is a path on the volume.
 */
export const DEFAULT_DATABASE_PATH = './db/zadosti.sqlite'

export const MIGRATIONS_DIRECTORY = fileURLToPath(new URL('../../db/migrations', import.meta.url))

/** The tables' descriptions, written by `pnpm db:types` from the migrations. */
export const SCHEMA_FILE = fileURLToPath(new URL('./schema.generated.ts', import.meta.url))

/**
 * Opens the app's database with deleted rows overwritten in its file, since the forms promise
 * when a request is gone from the app and from its snapshots (security § What is kept).
 */
export function openDatabase(path: string): OpenDatabase {
  return openDatabaseAt(path, { isErasingDeleted: true })
}

/**
 * Applies every pending migration in `db/migrations`. Called by `createZadosti` before the first
 * request, so no request meets an old schema. The folder may hold no migration yet.
 */
export function migrateDatabase(database: Database): Promise<void> {
  return migrateFrom(database, MIGRATIONS_DIRECTORY)
}

/** The app's SQLite file, `DATABASE_PATH` or the default. */
export function databasePath(environment: Environment): string {
  return databasePathOr(environment, DEFAULT_DATABASE_PATH)
}
