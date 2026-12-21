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

/*
 * A map is gone with the migration, so a column left with the old IDs could never be translated.
 */
function refuseForgottenReferences(mapped: TableChange[], to: SchemaSnapshot): void {
  for (let { to: target } of mapped) {
    let type = target.columns.find(({ primaryKey }) => primaryKey > 0)?.type
    for (let table of to.tables) {
      for (let { column, isToKey, table: referred } of table.references) {
        let own = table.columns.find(({ name }) => name === column)?.type
        if (isToKey && referred === target.name && own !== type) {
          throw new Error(
            `${table.name}.${column} refers to ${target.name}, whose key becomes ${type}, and stays ${own}: rebuild ${table.name} in the same migration`,
          )
        }
      }
    }
  }
}

/* A table that comes back, and where its rows may be when `up.sql` only gave it another name. */
function withoutRows(table: SchemaTable, gone: SchemaTable[]): string {
  let columns = ({ columns: all }: SchemaTable) => all.map(({ name }) => name).join()
  let renamed = gone.find((candidate) => columns(candidate) === columns(table))
  return renamed === undefined
    ? `-- Check: ${table.name} comes back empty.`
    : `-- Check: ${table.name} comes back empty and ${renamed.name} goes with its rows. If up.sql renamed it, rename it back.`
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
  let isGone = (name: string) => gone.some((table) => table.name === name)
  let isIndex = ({ type }: SchemaObject) => type === 'index'
  let goesWithRebuild = (object: SchemaObject) => rebuilt.length > 0 && !isIndex(object)
  let dropped = from.objects.filter((object) =>
    isIndex(object)
      ? isGone(object.table)
        ? /* One of its name is made before the table goes. */
          to.objects.some(({ name }) => name === object.name)
        : !isWritten(object.table) && !isIn(to, object)
      : goesWithRebuild(object) || !isIn(to, object),
  )
  let made = to.objects.filter((object) =>
    isIndex(object)
      ? !isWritten(object.table) && !isIn(from, object)
      : goesWithRebuild(object) || !isIn(from, object),
  )
  let written = (object: SchemaObject): string =>
    isIndex(object) && /^CREATE\s+UNIQUE/i.test(object.sql) && !isIn(from, object)
      ? `-- Check: ${object.name} is unique and new here, so settle the rows that share a value.\n${statement(object.sql)}`
      : statement(object.sql)
  let indexesOf = (table: string) =>
    to.objects.filter((object) => isIndex(object) && object.table === table)

  let mapped = rebuilt.filter((change) => idMap(change) !== null)
  refuseForgottenReferences(mapped, to)
  let mappedNames = new Set(mapped.map((change) => change.to.name))
  let blocks = [
    dropped.map(({ name, type }) => `DROP ${type.toUpperCase()} ${identifier(name)};`).join('\n'),
    ...added.map((table) =>
      [
        withoutRows(table, gone),
        statement(table.sql),
        ...indexesOf(table.name).map(({ sql }) => statement(sql)),
      ].join('\n'),
    ),
    mapped.map((change) => idMap(change)).join('\n'),
    ...rebuilt.map((change) =>
      [tableCopy(change, mappedNames, suffix), ...indexesOf(change.to.name).map(written)].join(
        '\n',
      ),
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
    made.map(written).join('\n'),
    mapped.map(dropIdMap).join('\n'),
  ]
  return {
    rebuilt: rebuilt.map((change) => change.to.name),
    script: blocks.filter((block) => block !== '').join('\n\n'),
  }
}

/** The first line that keeps the runner's own transaction off a migration. */
export const NO_TRANSACTION = '-- data-table/transaction: none'

/** The line of a script that sets its transaction, as `remix/data-table` reads it. */
export const TRANSACTION_DIRECTIVE =
  /^\s*--\s*data-table\/transaction\s*:\s*(auto|required|none)\s*$/im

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
