import type { SchemaObject, SchemaSnapshot, SchemaTable } from './schema-snapshot.server.ts'
import { identifier, isSameSql } from './sql-text.ts'
import { dropIdMap, idMap, tableCopy, type TableChange } from './table-copy.ts'

export type SchemaChangeOptions = {
  /** Whether a table that only loses columns loses them by `ALTER TABLE … DROP COLUMN`. */
  dropsColumns: boolean
  /** What a rebuilt table is called until it takes the old one's place. */
  suffix: 'new' | 'old'
}

export type SchemaChange = {
  /** The tables written anew, whose rows are copied. */
  rebuilt: string[]
  /** The statements in blocks, without a transaction of their own. */
  script: string
}

function statement(sql: string): string {
  return `${sql};`
}

function onlyLosesColumns({ from, to }: TableChange): boolean {
  return (
    to.columns.length < from.columns.length &&
    to.columns.every(({ name }) => from.columns.some((column) => column.name === name))
  )
}

/**
 * The SQL that takes one schema to another, in the order SQLite needs: what depends on a table goes
 * before the table and comes back after it. A trigger is read again at every rename, so a rebuild
 * drops them all first and makes them again last.
 */
export function schemaChange(
  from: SchemaSnapshot,
  to: SchemaSnapshot,
  { dropsColumns, suffix }: SchemaChangeOptions,
): SchemaChange {
  let tableIn = (schema: SchemaSnapshot, name: string): SchemaTable | undefined =>
    schema.tables.find((table) => table.name === name)
  let isIn = (schema: SchemaSnapshot, object: SchemaObject): boolean =>
    schema.objects.some(
      ({ name, sql, type }) =>
        name === object.name && type === object.type && isSameSql(sql, object.sql),
    )

  let changed = to.tables.flatMap((table) => {
    let before = tableIn(from, table.name)
    return before === undefined || isSameSql(before.sql, table.sql)
      ? []
      : [{ from: before, to: table }]
  })
  let narrowed = dropsColumns ? changed.filter(onlyLosesColumns) : []
  let rebuilt = changed.filter((change) => !narrowed.includes(change))
  let gone = from.tables.filter(({ name }) => tableIn(to, name) === undefined)
  let added = to.tables.filter(({ name }) => tableIn(from, name) === undefined)

  /* An index goes with its table, and its table brings it back. */
  let isWritten = (name: string) =>
    [...rebuilt.map((change) => change.to), ...added].some((table) => table.name === name)
  let isLeaving = (name: string) => isWritten(name) || gone.some((table) => table.name === name)
  let isIndex = ({ type }: SchemaObject) => type === 'index'
  let goesWithRebuild = (object: SchemaObject) => rebuilt.length > 0 && !isIndex(object)
  let dropped = from.objects.filter((object) =>
    isIndex(object)
      ? !isLeaving(object.table) && !isIn(to, object)
      : goesWithRebuild(object) || !isIn(to, object),
  )
  let made = to.objects.filter((object) =>
    isIndex(object)
      ? !isWritten(object.table) && !isIn(from, object)
      : goesWithRebuild(object) || !isIn(from, object),
  )
  let indexesOf = (table: string) =>
    to.objects
      .filter((object) => isIndex(object) && object.table === table)
      .map(({ sql }) => statement(sql))

  let mapped = rebuilt.filter((change) => idMap(change) !== null)
  let mappedNames = new Set(mapped.map((change) => change.to.name))
  let blocks = [
    dropped.map(({ name, type }) => `DROP ${type.toUpperCase()} ${identifier(name)};`).join('\n'),
    ...added.map(({ name, sql }) =>
      [`-- ${name} comes back empty.`, statement(sql), ...indexesOf(name)].join('\n'),
    ),
    mapped.map((change) => idMap(change)).join('\n'),
    ...rebuilt.map((change) =>
      [tableCopy(change, mappedNames, suffix), ...indexesOf(change.to.name)].join('\n'),
    ),
    ...narrowed.map(({ from: before, to: after }) =>
      before.columns
        .filter(({ name }) => !after.columns.some((column) => column.name === name))
        /* The last one first: a column's `CHECK` may name one added before it. */
        .toReversed()
        .map(({ name }) => `ALTER TABLE ${identifier(after.name)} DROP COLUMN ${identifier(name)};`)
        .join('\n'),
    ),
    gone
      .toReversed()
      .map(({ name }) => `DROP TABLE ${identifier(name)};`)
      .join('\n'),
    made.map(({ sql }) => statement(sql)).join('\n'),
    mapped.map(dropIdMap).join('\n'),
  ]
  return {
    rebuilt: rebuilt.map((change) => change.to.name),
    script: blocks.filter((block) => block !== '').join('\n\n'),
  }
}

/** The first line that keeps the runner's own transaction off a migration. */
export const NO_TRANSACTION = '-- data-table/transaction: none'

/**
 * A migration in its own transaction with the foreign keys off, which a rebuild of a table that
 * others refer to needs: `PRAGMA foreign_keys` changes nothing inside the runner's.
 *
 * @param comment The lines under the first one, each starting with `--`.
 */
export function framed(comment: string, script: string): string {
  return `${NO_TRANSACTION}
--
${comment}

PRAGMA foreign_keys = OFF;

BEGIN;

${script}

COMMIT;

PRAGMA foreign_keys = ON;
`
}
