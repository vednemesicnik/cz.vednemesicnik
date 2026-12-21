import type { Database } from 'remix/data-table'
import type { MigrationDescriptor } from 'remix/data-table/migrations'
import { loadMigrations } from 'remix/data-table/migrations/node'

import { openDatabase } from '../database.server.ts'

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
