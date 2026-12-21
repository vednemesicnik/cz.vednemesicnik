import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadMigrations } from 'remix/data-table/migrations/node'

import { downSql } from './down-sql.server.ts'
import { rebuildSql } from './rebuild-sql.server.ts'
import { schemaModule } from './schema-module.server.ts'
import { findMigration, migrationName } from './scratch-database.server.ts'

export type SchemaPaths = {
  /** The app's `db/migrations`. */
  migrationsDirectory: string
  /** The app's `app/data/schema.generated.ts`. */
  schemaFile: string
}

/**
 * What an app's `scripts/schema.ts` runs, on databases in memory only:
 *   - `types` writes the generated schema;
 *   - `down [migration]` writes the `down.sql` of a migration that has none;
 *   - `rebuild [migration]` writes a table rebuild over its draft in `up.sql`.
 *
 * Without a migration the last two take the newest.
 *
 * @returns The file written.
 */
export async function runSchemaCommand(
  [command, name]: readonly string[],
  { migrationsDirectory, schemaFile }: SchemaPaths,
): Promise<string> {
  if (command === 'types') {
    await writeFile(schemaFile, await schemaModule(migrationsDirectory))
    return schemaFile
  }
  if (command !== 'down' && command !== 'rebuild') {
    throw new Error(`${command ?? 'No command'}: expected types, down or rebuild`)
  }

  let migration = findMigration(await loadMigrations(migrationsDirectory), name)
  let directory = join(migrationsDirectory, migrationName(migration))
  if (command === 'rebuild') {
    let file = join(directory, 'up.sql')
    await writeFile(file, await rebuildSql(migrationsDirectory, name))
    return file
  }
  let file = join(directory, 'down.sql')
  if (migration.down !== undefined) {
    throw new Error(`${file} is written already. Delete it first to have it written again.`)
  }
  await writeFile(file, await downSql(migrationsDirectory, name))
  return file
}
