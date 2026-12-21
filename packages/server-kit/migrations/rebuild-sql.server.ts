import { openDatabase } from '../database.server.ts'
import { framed, schemaChange } from './schema-change.ts'
import {
  findMigration,
  migrateToBefore,
  migrationName,
  withScratch,
} from './scratch-database.server.ts'
import { schemaSnapshot, type SchemaSnapshot } from './schema-snapshot.server.ts'

/* A draft makes its tables from nothing, so an empty database reads it. */
async function draftOf(migration: string, up: string): Promise<SchemaSnapshot> {
  let { close, database } = openDatabase(':memory:')
  try {
    await database.executeScript(up)
    return await schemaSnapshot(database)
  } catch (error) {
    throw new Error(
      `${migration}: up.sql is not a draft of a rebuild, which holds only the new CREATE TABLE of each table to rebuild and its new indexes and triggers`,
      { cause: error },
    )
  } finally {
    await close()
  }
}

/* The schema with the draft's tables, indexes and triggers in place of those of the same name. */
function withDraft(current: SchemaSnapshot, draft: SchemaSnapshot): SchemaSnapshot {
  let replaced = <Item extends { name: string }>(items: Item[], drafted: Item[]): Item[] => [
    ...items.map((item) => drafted.find(({ name }) => name === item.name) ?? item),
    ...drafted.filter(({ name }) => !items.some((item) => item.name === name)),
  ]
  return {
    objects: replaced(current.objects, draft.objects),
    tables: replaced(current.tables, draft.tables),
  }
}

/* The comment a draft opens with, which says why the tables change. */
function openingComment(up: string): string {
  return /^(?:\s*--[^\n]*\n?)*/
    .exec(up)![0]
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n')
}

/**
 * The whole `up.sql` of a table rebuild from its draft: the new `CREATE TABLE` of each table to
 * rebuild, under the comment that says why.
 *
 * The indexes and triggers the tables have are made again as they are, unless the draft holds one
 * of the same name. An ID that turns from a counted integer into a CUID is translated wherever a
 * `REFERENCES` names it.
 *
 * @param directory The app's `db/migrations`.
 * @param name The migration's directory; the newest one when left out.
 */
export function rebuildSql(directory: string, name?: string): Promise<string> {
  return withScratch(directory, async (scratch) => {
    let migration = findMigration(scratch.migrations, name)
    let label = migrationName(migration)
    await migrateToBefore(scratch, migration)
    let current = await schemaSnapshot(scratch.database)
    let draft = await draftOf(label, migration.up)

    let unknown = draft.tables.find(
      (table) => !current.tables.some((candidate) => candidate.name === table.name),
    )
    if (unknown !== undefined) {
      throw new Error(
        `${label}: there is no table ${unknown.name} to rebuild. Add a new table to up.sql once the rebuild is written.`,
      )
    }
    let change = schemaChange(current, withDraft(current, draft), {
      dropsColumns: false,
      suffix: 'new',
    })
    if (change.rebuilt.length === 0) {
      throw new Error(`${label}: up.sql changes no table, so there is nothing to rebuild`)
    }
    let comment = openingComment(migration.up)
    return framed(
      comment === '' ? `-- Rebuilds ${change.rebuilt.join(', ')}.` : comment,
      change.script,
    )
  })
}
