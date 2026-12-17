import type { Database } from 'remix/data-table'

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

type Column = { name: string; notnull: number; pk: number; type: string }

async function rowsOf(database: Database, text: string, values: unknown[] = []) {
  let result = await database.exec({ text, values })
  return result.rows ?? []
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
  let tables = await rowsOf(
    database,
    `SELECT list.name AS name, list.strict AS strict, schema.sql AS sql
      FROM pragma_table_list AS list JOIN sqlite_schema AS schema
        ON schema.name = list.name AND schema.type = 'table'
      WHERE list.schema = 'main' AND list.type = 'table'
        AND list.name NOT LIKE 'sqlite\\_%' ESCAPE '\\'
        AND list.name NOT LIKE 'data\\_table\\_%' ESCAPE '\\'
      ORDER BY list.name`,
  )

  for (let table of tables) {
    let name = String(table['name'])
    let createSql = squeezed(String(table['sql']))
    let columns = (await rowsOf(
      database,
      'SELECT name, type, "notnull", pk FROM pragma_table_info(?)',
      [name],
    )) as Column[]
    let references = new Set(
      (await rowsOf(database, 'SELECT "from" FROM pragma_foreign_key_list(?)', [name])).map((row) =>
        String(row['from']),
      ),
    )
    let keys = columns.filter((column) => column.pk > 0)
    let key = keys.length === 1 ? keys[0] : undefined
    let isSingleRow = isOneRow(createSql, key)

    if (Number(table['strict']) !== 1) departures.push(`${name}: the table is not STRICT`)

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
          Number(column.notnull) !== 1 ||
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
