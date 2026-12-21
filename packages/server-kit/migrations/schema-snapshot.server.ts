import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { readRow } from '../row-reader.server.ts'
import { isSameSql } from './sql-text.ts'

export type SchemaColumn = {
  hasDefault: boolean
  /** Computed by SQLite from the row's other columns, so nothing writes it. */
  isGenerated: boolean
  /** `NOT NULL`, or the primary key. */
  isRequired: boolean
  name: string
  /** Its place in the primary key from 1, or 0. */
  primaryKey: number
  type: string
}

/** A column that refers to another table. */
export type SchemaReference = {
  column: string
  /** Whether the schema has the table: a draft may name one still to be made. */
  isMade: boolean
  isToKey: boolean
  table: string
  /** The column there, `null` while the table is not made and none is named. */
  target: string | null
}

/** A table's own `CREATE TABLE`, with what SQLite reads out of it. */
export type SchemaTable = {
  columns: SchemaColumn[]
  name: string
  references: SchemaReference[]
  sql: string
  /** The columns no two rows may share, `email` or `source, email`, the key's first. */
  uniques: string[]
}

/** An index, a trigger or a view. */
export type SchemaObject = {
  name: string
  sql: string
  /** The table an index or a trigger is on. */
  table: string
  type: 'index' | 'trigger' | 'view'
}

/** What a database's migrations made, each kind in the order it was made. */
export type SchemaSnapshot = { objects: SchemaObject[]; tables: SchemaTable[] }

async function columnsOf(database: Database, table: string): Promise<SchemaColumn[]> {
  let found = await database.exec(
    sql`SELECT name, type, "notnull" AS required, dflt_value IS NOT NULL AS has_default, pk,
        hidden IN (2, 3) AS is_generated
      FROM pragma_table_xinfo(${table}) WHERE hidden != 1 ORDER BY cid`,
  )
  return (found.rows ?? []).map((raw) => {
    let row = readRow(`pragma_table_xinfo(${table})`, raw)
    return {
      hasDefault: row.bool('has_default'),
      isGenerated: row.bool('is_generated'),
      isRequired: row.bool('required') || row.integer('pk') > 0,
      name: row.text('name'),
      primaryKey: row.integer('pk'),
      type: row.text('type').toUpperCase(),
    }
  })
}

async function referencesOf(database: Database, table: string): Promise<SchemaReference[]> {
  let found = await database.exec(
    sql`SELECT "from" AS column_name, "table" AS table_name, "to" AS target
      FROM pragma_foreign_key_list(${table}) ORDER BY id, seq`,
  )
  return (found.rows ?? []).map((raw) => {
    let row = readRow(`pragma_foreign_key_list(${table})`, raw)
    return {
      column: row.text('column_name'),
      isMade: false,
      isToKey: false,
      table: row.text('table_name'),
      target: row.optionalText('target'),
    }
  })
}

function keyOf(columns: SchemaColumn[]): string[] {
  let key = columns
    .filter(({ primaryKey }) => primaryKey > 0)
    .toSorted((one, other) => one.primaryKey - other.primaryKey)
  return key.length === 0 ? [] : [key.map(({ name }) => name).join(', ')]
}

/* `UNIQUE` inside the table; an index made on its own is an object of the schema. */
async function uniquesOf(database: Database, table: string): Promise<string[]> {
  let found = await database.exec(
    sql`SELECT (SELECT group_concat(name, ', ') FROM pragma_index_info(list.name)) AS columns
      FROM pragma_index_list(${table}) AS list WHERE list.origin = 'u' ORDER BY list.seq`,
  )
  return (found.rows ?? []).map((raw) =>
    readRow(`pragma_index_list(${table})`, raw).text('columns'),
  )
}

/**
 * The schema with each reference settled by the tables it holds: one that names no column means
 * the key, and only a reference to the key follows a key that changes.
 */
export function withSettledReferences({ objects, tables }: SchemaSnapshot): SchemaSnapshot {
  return {
    objects,
    tables: tables.map((table) => ({
      ...table,
      references: table.references.map((reference) => {
        let referred = tables.find(({ name }) => name === reference.table)
        let [key] = keyOf(referred?.columns ?? [])
        let target = reference.target ?? key ?? null
        let isToKey = target !== null && target === key
        return { ...reference, isMade: referred !== undefined, isToKey, target }
      }),
    })),
  }
}

/** Everything in the schema but SQLite's own objects and the migration runner's journal. */
export async function schemaSnapshot(database: Database): Promise<SchemaSnapshot> {
  let found = await database.exec(
    sql`SELECT type, name, tbl_name, sql FROM sqlite_schema
      WHERE sql IS NOT NULL
        AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'
        AND name NOT LIKE 'data\\_table\\_%' ESCAPE '\\'
      ORDER BY rowid`,
  )
  let snapshot: SchemaSnapshot = { objects: [], tables: [] }
  for (let raw of found.rows ?? []) {
    let row = readRow('sqlite_schema', raw)
    let type = row.oneOf('type', ['index', 'table', 'trigger', 'view'])
    let [name, text] = [row.text('name'), row.text('sql')]
    if (type === 'table') {
      let columns = await columnsOf(database, name)
      snapshot.tables.push({
        columns,
        name,
        references: await referencesOf(database, name),
        sql: text,
        uniques: [...keyOf(columns), ...(await uniquesOf(database, name))],
      })
    } else {
      snapshot.objects.push({ name, sql: text, table: row.text('tbl_name'), type })
    }
  }
  return withSettledReferences(snapshot)
}

/**
 * The names of what differs between two schemas, `table links` or `index links_updated_by`, empty
 * when they are the same.
 */
export function schemaDifferences(one: SchemaSnapshot, other: SchemaSnapshot): string[] {
  let [first, second] = [one, other].map(
    ({ objects, tables }) =>
      new Map([
        ...tables.map(({ name, sql: text }) => [`table ${name}`, text] as const),
        ...objects.map(({ name, sql: text, type }) => [`${type} ${name}`, text] as const),
      ]),
  ) as [Map<string, string>, Map<string, string>]
  return [...new Set([...first.keys(), ...second.keys()])]
    .filter((key) => {
      let [before, after] = [first.get(key), second.get(key)]
      return before === undefined || after === undefined || !isSameSql(before, after)
    })
    .sort()
}
