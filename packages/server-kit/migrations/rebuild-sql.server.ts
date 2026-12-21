import { openDatabase } from '../database.server.ts'
import { framed, schemaChange, TRANSACTION_DIRECTIVE } from './schema-change.ts'
import {
  findMigration,
  migrateToBefore,
  migrationName,
  scriptFault,
  withScratch,
} from './scratch-database.server.ts'
import {
  schemaSnapshot,
  type SchemaSnapshot,
  withSettledReferences,
} from './schema-snapshot.server.ts'
import { withoutComments } from './sql-text.ts'

type Draft = {
  /** Every comment outside the definitions, which says why the tables change. */
  comment: string
  schema: SchemaSnapshot
}

/*
 * What a draft holds besides its definitions. SQLite keeps a definition as it was written from the
 * name on, so what is left is the comments and any statement of another kind.
 */
function outsideDefinitions(up: string, { objects, tables }: SchemaSnapshot): string {
  let rest = [...tables, ...objects].reduce((text, { sql }) => {
    let fromName = sql.replace(/^CREATE\s+(?:UNIQUE\s+)?\w+\s+/i, '')
    return text.replace(fromName, () => '')
  }, up)
  return rest.replace(
    /\bCREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX|TRIGGER|VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:;|$)/gi,
    '',
  )
}

/* A draft makes its tables from nothing, so an empty database reads it. */
async function readDraft(migration: string, up: string): Promise<Draft> {
  let refusal = `${migration}: up.sql is not a draft of a rebuild, which holds only the new CREATE TABLE of each table to rebuild and their new indexes and triggers`
  let { close, database } = openDatabase(':memory:')
  try {
    await database.executeScript(up)
    let schema = await schemaSnapshot(database)
    let rest = outsideDefinitions(up, schema)
    let other = withoutComments(rest).replace(/\s+/g, ' ').trim()
    if (other !== '') throw new Error(`it also holds: ${other.slice(0, 80)}`)
    let comment = rest
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !TRANSACTION_DIRECTIVE.test(line))
      .join('\n')
    return { comment, schema }
  } catch (error) {
    let { cause, message } = error as Error
    throw new Error(`${refusal} (${cause instanceof Error ? cause.message : message})`, {
      cause: error,
    })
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
  return withSettledReferences({
    objects: replaced(current.objects, draft.objects),
    tables: replaced(current.tables, draft.tables),
  })
}

/**
 * The whole `up.sql` of a table rebuild from its draft: the new `CREATE TABLE` of each table to
 * rebuild, under the draft's comments, which say why.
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
    let { comment, schema: draft } = await readDraft(label, migration.up)

    let unknown = draft.tables.find(
      (table) => !current.tables.some((candidate) => candidate.name === table.name),
    )
    if (unknown !== undefined) {
      throw new Error(
        `${label}: there is no table ${unknown.name} to rebuild. Add a new table to up.sql once the rebuild is written.`,
      )
    }
    let target = withDraft(current, draft)
    let change = schemaChange(current, target, {
      dropsColumns: false,
      suffix: 'new',
    })
    if (change.rebuilt.length === 0) {
      throw new Error(`${label}: up.sql changes no table, so there is nothing to rebuild`)
    }
    let fault = await scriptFault(scratch, change.script, target, true)
    if (fault !== null) {
      throw new Error(
        `${label}: the rebuild written from this draft fails (${fault}). If an index or a trigger no longer fits its table, its new shape goes into the draft under its name.`,
      )
    }
    return framed(
      comment === '' ? `-- Rebuilds ${change.rebuilt.join(', ')}.` : comment,
      change.script,
    )
  })
}
