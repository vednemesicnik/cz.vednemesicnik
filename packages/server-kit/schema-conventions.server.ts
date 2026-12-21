import type { Database } from 'remix/data-table'

import { readRow, type RowReader } from './row-reader.server.ts'

/*
 * The conventions every Remix app's schema keeps (`docs/migrations.md` § Writing the SQL), read
 * from a migrated database rather than from its SQL, so a table rebuilt or renamed later is held
 * to them as it stands. Each app's suite migrates a database in memory and expects no departure.
 */

/**
 * A question a boolean column's name asks: `is_admin`, `has_meet`, `can_edit`, `keeps_content`,
 * `are_votes_visible`.
 */
const BOOLEAN_NAME = /^(is|are|has|can|keeps)_/

type Column = { isRequired: boolean; name: string; primaryKey: number; type: string }

/** @param source What the rows are of, by which an error names their columns. */
async function readRows(
  database: Database,
  source: string,
  text: string,
  values: unknown[] = [],
): Promise<RowReader[]> {
  let result = await database.exec({ text, values })
  return (result.rows ?? []).map((row) => readRow(source, row))
}

async function columnsOf(database: Database, table: string): Promise<Column[]> {
  let rows = await readRows(
    database,
    `pragma_table_info(${table})`,
    'SELECT name, type, "notnull" AS required, pk FROM pragma_table_info(?)',
    [table],
  )
  return rows.map((row) => ({
    isRequired: row.bool('required'),
    name: row.text('name'),
    primaryKey: row.integer('pk'),
    type: row.text('type'),
  }))
}

/* The names of the table's columns with `REFERENCES`. */
async function referencesOf(database: Database, table: string): Promise<Set<string>> {
  let rows = await readRows(
    database,
    `pragma_foreign_key_list(${table})`,
    'SELECT "from" AS column_name FROM pragma_foreign_key_list(?)',
    [table],
  )
  return new Set(rows.map((row) => row.text('column_name')))
}

/* SQL in lower case without whitespace or quotes, so two spellings of one clause compare equal. */
function squeezed(text: string): string {
  return text.toLowerCase().replace(/[\s"`]/g, '')
}

/* Whether the table's SQL holds `CHECK (<expression>)`, however it is spaced or quoted. */
function hasCheck(createSql: string, expression: string): boolean {
  return createSql.includes(`check(${squeezed(expression)})`)
}

/* A one-row table, whose `INTEGER` key names its only row and counts nothing. */
function isOneRow(createSql: string, key: Column | undefined): boolean {
  return key?.name === 'id' && key.type === 'INTEGER' && hasCheck(createSql, 'id = 1')
}

/**
 * Every departure of a migrated schema from the conventions, one line each, empty when it keeps
 * them all:
 *   - a table that is not `STRICT`;
 *   - a primary key of one column that is not `TEXT`, except the `id` of a one-row table with
 *     `CHECK (id = 1)`; the columns of a composite key are held only as references;
 *   - a reference that is not `TEXT`: a column with `REFERENCES`, or named `id` or `*_id`;
 *   - a boolean, a column named as a question, that is not `INTEGER NOT NULL` with
 *     `CHECK (x IN (0, 1))`.
 *
 * SQLite's own tables and the migration runner's journal (`data_table_*`) are not the app's.
 *
 * @param database A database the app's migrations have run on.
 * @returns The departures, as `table.column: what is wrong`.
 */
export async function schemaDepartures(database: Database): Promise<string[]> {
  let departures: string[] = []
  let tables = await readRows(
    database,
    'pragma_table_list',
    `SELECT list.name AS name, list.strict AS strict, schema.sql AS sql
      FROM pragma_table_list AS list JOIN sqlite_schema AS schema
        ON schema.name = list.name AND schema.type = 'table'
      WHERE list.schema = 'main' AND list.type = 'table'
        AND list.name NOT LIKE 'sqlite\\_%' ESCAPE '\\'
        AND list.name NOT LIKE 'data\\_table\\_%' ESCAPE '\\'
      ORDER BY list.name`,
  )

  for (let table of tables) {
    let name = table.text('name')
    let createSql = squeezed(table.text('sql'))
    let columns = await columnsOf(database, name)
    let references = await referencesOf(database, name)
    let keys = columns.filter((column) => column.primaryKey > 0)
    let key = keys.length === 1 ? keys[0] : undefined
    let isSingleRow = isOneRow(createSql, key)

    if (!table.bool('strict')) departures.push(`${name}: the table is not STRICT`)

    if (key !== undefined && key.type !== 'TEXT' && !isSingleRow) {
      departures.push(`${name}.${key.name}: a primary key is ${key.type}, not TEXT`)
    }

    for (let column of columns) {
      let isReference =
        references.has(column.name) || column.name === 'id' || column.name.endsWith('_id')
      let isReported = column === key || (isSingleRow && column.name === 'id')
      if (isReference && !isReported && column.type !== 'TEXT') {
        departures.push(`${name}.${column.name}: a reference is ${column.type}, not TEXT`)
      }

      if (
        BOOLEAN_NAME.test(column.name) &&
        (column.type !== 'INTEGER' ||
          !column.isRequired ||
          !hasCheck(createSql, `${column.name} IN (0, 1)`))
      ) {
        departures.push(
          `${name}.${column.name}: a boolean is not INTEGER NOT NULL with CHECK (${column.name} IN (0, 1))`,
        )
      }
    }
  }

  return departures
}
