import type { Database } from 'remix/data-table'
import type { MigrationDescriptor } from 'remix/data-table/migrations'
import { loadMigrations } from 'remix/data-table/migrations/node'

import { openDatabase } from '../database.server.ts'
import { schemaDifferences, schemaSnapshot, type SchemaSnapshot } from './schema-snapshot.server.ts'

/** An app's migrations and a database in memory none of them has run on yet. */
export type Scratch = { database: Database; migrations: MigrationDescriptor[] }

/** The name of a migration's directory. */
export function migrationName({ id, name }: MigrationDescriptor): string {
  return `${id}_${name}`
}

/** Hands `run` a scratch database and closes it afterwards, whatever came of it. */
export async function withScratch<Result>(
  directory: string,
  run: (scratch: Scratch) => Promise<Result>,
): Promise<Result> {
  let migrations = await loadMigrations(directory)
  let { close, database } = openDatabase(':memory:')
  try {
    return await run({ database, migrations })
  } finally {
    await close()
  }
}

/**
 * The migration named, or the newest one.
 *
 * @param name The migration's directory, `20261230120000_links_note`.
 */
export function findMigration(
  migrations: MigrationDescriptor[],
  name: string | undefined,
): MigrationDescriptor {
  let found =
    name === undefined
      ? migrations.at(-1)
      : migrations.find((migration) => migrationName(migration) === name)
  if (found === undefined) throw new Error(`${name ?? 'The newest migration'}: no such migration`)
  return found
}

/** Applies every migration before `migration`, none when it is the first. */
export async function migrateToBefore(
  { database, migrations }: Scratch,
  migration: MigrationDescriptor,
): Promise<void> {
  let previous = migrations[migrations.indexOf(migration) - 1]
  if (previous !== undefined) await database.migrate(migrations, { to: previous.id })
}

/**
 * What is wrong with a script that should make `target` of the scratch database's schema, or
 * `null`: SQLite's reason when it fails, else what it leaves different. The database is left as it
 * was.
 *
 * @param script Without a frame of its own.
 * @param isFramed Whether it will run in one, and so with the foreign keys off.
 */
export async function scriptFault(
  { database }: Scratch,
  script: string,
  target: SchemaSnapshot,
  isFramed: boolean,
): Promise<string | null> {
  /* Inside a savepoint the pragma would change nothing. */
  if (isFramed) await database.executeScript('PRAGMA foreign_keys = OFF;')
  await database.executeScript('SAVEPOINT trial;')
  try {
    await database.executeScript(script)
    let differences = schemaDifferences(await schemaSnapshot(database), target)
    return differences.length === 0 ? null : `it leaves ${differences.join(', ')} different`
  } catch (error) {
    let { cause, message } = error as Error
    return cause instanceof Error ? cause.message : message
  } finally {
    await database.executeScript('ROLLBACK TO trial; RELEASE trial; PRAGMA foreign_keys = ON;')
  }
}
