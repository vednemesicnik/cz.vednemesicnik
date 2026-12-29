import { schemaSnapshot, type SchemaColumn, type SchemaTable } from './schema-snapshot.server.ts'
import { withScratch } from './scratch-database.server.ts'
import { withoutComments } from './sql-text.ts'

/* `ColumnBuilder` only where a table keeps bytes: an import nothing uses fails an app's lint. */
function header(tables: SchemaTable[]): string {
  let isKeepingBytes = tables.some(({ columns }) => columns.some(({ type }) => type === 'BLOB'))
  let names = isKeepingBytes
    ? 'column, table, type ColumnBuilder, type TableRow'
    : 'column, table, type TableRow'
  return `/* Written by \`pnpm db:types\` from the migrations in db/migrations, never by hand. */
import { ${names} } from 'remix/data-table'
`
}

/** The width oxfmt breaks a line at in every app and package. */
const LINE_WIDTH = 100

function camelCase(name: string): string {
  return name.replace(/_([a-z0-9])/g, (_, letter: string) => letter.toUpperCase())
}

function pascalCase(name: string): string {
  let camel = camelCase(name)
  return camel.charAt(0).toUpperCase() + camel.slice(1)
}

/* A text as oxfmt quotes it. */
function quoted(text: string): string {
  return text.includes("'") && !text.includes('"')
    ? JSON.stringify(text)
    : `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
}

const LITERAL = `(?:'(?:[^']|'')*'|-?\\d+)`

/* The values a `CHECK (column IN (…))` allows, as SQL writes them, or `null` without one. */
function allowedValues(table: SchemaTable, column: string): string[] | null {
  let list = new RegExp(
    `CHECK\\s*\\(\\s*"?${column}"?\\s+IN\\s*\\(\\s*(${LITERAL}(?:\\s*,\\s*${LITERAL})*)\\s*\\)\\s*\\)`,
    'i',
  ).exec(withoutComments(table.sql))
  return list === null ? null : list[1]!.match(new RegExp(LITERAL, 'g'))
}

function columnLine(table: SchemaTable, column: SchemaColumn): string {
  let suffix = column.isRequired ? '' : '.nullable()'
  let line = (builder: string) => `    ${column.name}: ${builder}${suffix},`
  let values = allowedValues(table, column.name)

  if (column.type === 'INTEGER') {
    let isBoolean = values !== null && values.toSorted().join() === '0,1'
    return line(isBoolean ? 'column.boolean()' : 'column.integer()')
  }
  /* data-table asks for a precision, and SQLite keeps a double of 15 digits whatever it says. */
  if (column.type === 'REAL') return line('column.decimal(15, 6)')
  /* `binary()` alone is a column of `unknown`. */
  if (column.type === 'BLOB') {
    let bytes = 'column.binary() as ColumnBuilder<Uint8Array>'
    return line(column.isRequired ? bytes : `(${bytes})`)
  }
  if (column.type !== 'TEXT') {
    throw new Error(
      `${table.name}.${column.name}: ${column.type} has no column type here, only TEXT, INTEGER, REAL and BLOB do`,
    )
  }
  if (values === null || !values.every((value) => value.startsWith("'")))
    return line('column.text()')

  let texts = values.map((value) => quoted(value.slice(1, -1).replaceAll("''", "'")))
  /* `as const`, or the column's type is any text and not one of the list. */
  let list = `.enum([${texts.join(', ')}] as const)`
  let short = line(`column${list}`)
  if (short.length <= LINE_WIDTH) return short
  /* oxfmt breaks at the calls first when there are more of them, and only then inside the list. */
  let isChainFitting = !column.isRequired && `      ${list}`.length <= LINE_WIDTH
  return isChainFitting
    ? `    ${column.name}: column\n      ${list}\n      ${suffix},`
    : line(`column.enum([\n${texts.map((text) => `      ${text},\n`).join('')}    ] as const)`)
}

function tableBlock(table: SchemaTable): string {
  let keys = table.columns
    .filter(({ primaryKey }) => primaryKey > 0)
    .toSorted((one, other) => one.primaryKey - other.primaryKey)
    .map(({ name }) => quoted(name))
  if (keys.length === 0) {
    throw new Error(`${table.name}: a table without a primary key cannot be described`)
  }
  /* data-table takes `id` for the key unless it is told another. */
  let primaryKey = keys.join() === "'id'" ? '' : `\n  primaryKey: [${keys.join(', ')}],`
  return `
export const ${camelCase(table.name)} = table({
  name: ${quoted(table.name)},
  columns: {
${table.columns.map((column) => columnLine(table, column)).join('\n')}
  },${primaryKey}
})

export type ${pascalCase(table.name)}Row = TableRow<typeof ${camelCase(table.name)}>
`
}

/**
 * The module an app checks in as `app/data/schema.generated.ts`: a `table()` of `remix/data-table`
 * for every table its migrations make, and the type of its rows. A `CHECK (x IN (0, 1))` is a
 * boolean, a list of texts a union, a `REAL` a number and a `BLOB` its bytes. The app's suite expects the file to equal it.
 *
 * @param directory The app's `db/migrations`.
 */
export function schemaModule(directory: string): Promise<string> {
  return withScratch(directory, async ({ database, migrations }) => {
    await database.migrate(migrations)
    let { tables } = await schemaSnapshot(database)
    return [
      header(tables),
      ...tables.toSorted((one, other) => (one.name < other.name ? -1 : 1)).map(tableBlock),
    ].join('')
  })
}
