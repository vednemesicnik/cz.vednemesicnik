import type { SchemaColumn, SchemaReference, SchemaTable } from './schema-snapshot.server.ts'
import { checksOf, identifier, isSameSql } from './sql-text.ts'

/*
 * One table rebuilt in the shape of another (`docs/migrations.md` § Rebuilding a table): a new
 * table, every row copied, the old one dropped and the new one renamed.
 */

/** A table in both shapes. */
export type TableChange = { from: SchemaTable; to: SchemaTable }

/** What a new row's ID is made of in SQL: `c` and 23 random hex digits, which `isRowId()` accepts. */
const NEW_ROW_ID = `'c' || substr(lower(hex(randomblob(12))), 1, 23)`

/* The key of a table keyed by one column. */
function keyOf(table: SchemaTable): SchemaColumn | undefined {
  let keys = table.columns.filter(({ primaryKey }) => primaryKey > 0)
  return keys.length === 1 ? keys[0] : undefined
}

function mapName(table: string): string {
  return identifier(`ids_${table}`)
}

/**
 * The map from a table's old IDs to its new ones, or `null` when its key keeps its type: a counted
 * integer gets a CUID, and a CUID the number its row was written under.
 */
export function idMap({ from, to }: TableChange): string | null {
  let [old, now] = [keyOf(from), keyOf(to)]
  if (old === undefined || now === undefined || old.name !== now.name || old.type === now.type) {
    return null
  }
  let value = now.type === 'INTEGER' ? 'rowid' : NEW_ROW_ID
  return `CREATE TEMP TABLE ${mapName(to.name)} (old ${old.type} PRIMARY KEY, new ${now.type} NOT NULL UNIQUE);
INSERT INTO ${mapName(to.name)} (old, new)
SELECT ${identifier(old.name)}, ${value} FROM ${identifier(from.name)};`
}

/** The end of a map, which is a temporary table of the connection the app goes on using. */
export function dropIdMap({ to }: TableChange): string {
  return `DROP TABLE temp.${mapName(to.name)};`
}

/* The table whose map translates the column: its own for its key, else the one it refers to. */
function mapFor({ to }: TableChange, column: string, mapped: ReadonlySet<string>): string | null {
  let isKey = keyOf(to)?.name === column
  if (isKey && mapped.has(to.name)) return to.name
  let target = to.references.find(
    (reference) => reference.isToKey && reference.column === column,
  )?.table
  return target !== undefined && mapped.has(target) ? target : null
}

/*
 * What the schemas do not say and whoever reviews the migration has to. On the way back, a column
 * that goes is the one `up.sql` added, which leaves nothing to ask.
 */
function openQuestions(
  change: TableChange,
  mapped: ReadonlySet<string>,
  suffix: 'new' | 'old',
): string[] {
  let { from, to } = change
  let isIn = (table: SchemaTable, name: string) =>
    table.columns.some((column) => column.name === name)
  let lost = from.columns
    .filter(({ isGenerated, name }) => suffix === 'new' && !isGenerated && !isIn(to, name))
    .map(({ name }) => `${name} is not in the new table, so its values are lost`)
  let written = to.columns.filter(({ isGenerated }) => !isGenerated)
  let missing = written
    .filter(({ name }) => !isIn(from, name))
    .flatMap(({ hasDefault, isRequired, name }) => {
      if (isRequired && !hasDefault)
        return [`${name} is required and has nothing to copy, so give it a value`]
      return suffix === 'old' ? [`${name} comes back without the values up.sql dropped`] : []
    })
  let changed = written.flatMap((column) => {
    let old = from.columns.find(({ name }) => name === column.name)
    if (old === undefined) return []
    if (old.type !== column.type && mapFor(change, column.name, mapped) === null) {
      return [`${column.name} was ${old.type} and is ${column.type}, so translate its values`]
    }
    return column.isRequired && !old.isRequired
      ? [`${column.name} could be NULL and no longer can, so give those rows a value`]
      : []
  })
  let copied = written.filter(({ name }) => isIn(from, name)).map(({ name }) => name)
  let narrower = checksOf(to.sql)
    .filter((check) => !checksOf(from.sql).some((old) => isSameSql(old, check)))
    .filter((check) => copied.some((name) => new RegExp(`\\b${name}\\b`).test(check)))
    .map((check) => `${check} is new here, so delete or translate the rows it refuses`)
  let unique = to.uniques
    .filter((columns) => !from.uniques.includes(columns))
    /* A column with nothing to copy holds `NULL`s, which are never the same. */
    .filter((columns) => columns.split(', ').every((name) => copied.includes(name)))
    .map((columns) => `${columns} is unique only here, so settle the rows that share a value`)
  let refersTo = ({ column, table, target }: SchemaReference) =>
    `${column} refers to ${table}.${target}`
  let referring = to.references
    .filter(({ column, isMade }) => isMade && copied.includes(column))
    .map(refersTo)
    .filter((reference) => !from.references.map(refersTo).includes(reference))
    .map((reference) => `${reference} only here, so translate the values no row there has`)
  let unmade = to.references
    .filter(({ isMade }) => !isMade)
    .map(({ column, table }) => {
      let rows = copied.includes(column) ? `, with a row for every value ${column} holds` : ''
      return `${column} refers to ${table}, which is still to be made here${rows}`
    })
  return [...lost, ...missing, ...changed, ...narrower, ...unique, ...referring, ...unmade]
}

/**
 * The SQL of one rebuild, a `Check:` comment above it for each thing the schemas leave open.
 *
 * Every row keeps its `rowid`, which is the order of writing, unless the table counts its own.
 *
 * @param mapped The tables whose IDs change, with a map made by `idMap()`.
 * @param suffix What the table is called until it takes the old one's place.
 */
export function tableCopy(
  change: TableChange,
  mapped: ReadonlySet<string>,
  suffix: 'new' | 'old',
): string {
  let { from, to } = change
  let name = identifier(to.name)
  let temporary = identifier(`${to.name}_${suffix}`)
  let copied = to.columns.filter(
    ({ isGenerated, name: column }) =>
      !isGenerated && from.columns.some((candidate) => candidate.name === column),
  )
  let values = copied.map(({ name: column }) => {
    let map = mapFor(change, column, mapped)
    return map === null
      ? `t.${identifier(column)}`
      : `(SELECT new FROM ${mapName(map)} WHERE old = t.${identifier(column)})`
  })
  let names = copied.map((column) => identifier(column.name))
  if (keyOf(to)?.type !== 'INTEGER') {
    names.unshift('rowid')
    values.unshift('t.rowid')
  }

  return [
    `-- ${to.name}`,
    ...openQuestions(change, mapped, suffix).map((question) => `-- Check: ${question}.`),
    `${to.sql.replace(/^CREATE TABLE\s+("(?:[^"]|"")*"|\w+)/i, () => `CREATE TABLE ${temporary}`)};`,
    '',
    `INSERT INTO ${temporary} (${names.join(', ')})`,
    'SELECT',
    values.map((value) => `  ${value}`).join(',\n'),
    `FROM ${name} AS t`,
    'ORDER BY t.rowid;',
    `DROP TABLE ${name};`,
    `ALTER TABLE ${temporary} RENAME TO ${name};`,
  ].join('\n')
}
