import type { AnyTable, ColumnDefinition, DataManipulationResult, TableRow } from 'remix/data-table'
import { getTableColumnDefinitions, getTableName } from 'remix/data-table'

import { parseStamp, stamp as stampOf } from './stamp.ts'

/*
 * What a raw `` sql`…` `` returns, read with the conventions of `docs/migrations.md`. The driver
 * hands its rows over untyped, and a column that is missing or holds something else fails here
 * by its name instead of reaching a screen as `undefined`, `NaN` or the wrong branch.
 */

/** One row, read column by column: for what no table has, such as a join's or a computed column. */
export type RowReader = {
  bool(column: string): boolean
  bytes(column: string): Uint8Array
  integer(column: string): number
  oneOf<const Value extends string>(column: string, values: readonly Value[]): Value
  optionalInteger(column: string): number | null
  optionalStamp(column: string): Temporal.Instant | null
  optionalText(column: string): string | null
  /** A number that may have a fraction, from a `REAL` column. */
  real(column: string): number
  stamp(column: string): Temporal.Instant
  text(column: string): string
}

/** A column is missing from a row, or holds what its reader does not take. */
export class RowShapeError extends Error {
  override name = 'RowShapeError'
}

/** @param source What the row is of, a table's name as a rule: an error names the column by it. */
export function readRow(source: string, row: Record<string, unknown>): RowReader {
  function valueOf(column: string): unknown {
    if (!Object.hasOwn(row, column)) throw new RowShapeError(`${source}.${column}: no such column`)
    return row[column]
  }

  /* The kind of value and not the value itself, which may be somebody's personal data. */
  function refuse(column: string, expected: string): never {
    let value = row[column]
    let got = value === null ? 'NULL' : typeof value
    throw new RowShapeError(`${source}.${column}: expected ${expected}, got ${got}`)
  }

  function optional<Value>(column: string, read: (column: string) => Value): Value | null {
    return valueOf(column) === null ? null : read(column)
  }

  function text(column: string): string {
    let value = valueOf(column)
    return typeof value === 'string' ? value : refuse(column, 'text')
  }

  function integer(column: string): number {
    let value = valueOf(column)
    return Number.isSafeInteger(value) ? (value as number) : refuse(column, 'an integer')
  }

  function stamp(column: string): Temporal.Instant {
    let value = text(column)
    let instant = parseStamp(value)
    /* Another form of the same instant would sort wrong among the rest, which are compared as text. */
    return instant !== null && stampOf(instant) === value ? instant : refuse(column, 'a stamp')
  }

  return {
    bool(column) {
      let value = integer(column)
      return value === 1 || (value === 0 ? false : refuse(column, '0 or 1'))
    },
    bytes(column) {
      let value = valueOf(column)
      return value instanceof Uint8Array ? value : refuse(column, 'bytes')
    },
    integer,
    oneOf(column, values) {
      let value = text(column)
      return values.find((candidate) => candidate === value) ?? refuse(column, values.join(' | '))
    },
    optionalInteger: (column) => optional(column, integer),
    optionalStamp: (column) => optional(column, stamp),
    optionalText: (column) => optional(column, text),
    real(column) {
      let value = valueOf(column)
      return Number.isFinite(value) ? (value as number) : refuse(column, 'a number')
    },
    stamp,
    text,
  }
}

function readColumn(
  source: string,
  row: Record<string, unknown>,
  column: string,
  definition: ColumnDefinition,
): unknown {
  let reader = readRow(source, row)
  if (definition.nullable === true && row[column] === null) return null

  switch (definition.type) {
    case 'binary':
      return reader.bytes(column)
    case 'boolean':
      return reader.bool(column)
    case 'decimal':
      return reader.real(column)
    case 'enum':
      return reader.oneOf(column, definition.enumValues ?? [])
    case 'integer':
      return reader.integer(column)
    case 'text':
      return reader.text(column)
    default:
      throw new RowShapeError(`${source}.${column}: no reader for a column of ${definition.type}`)
  }
}

/**
 * The rows of a raw `SELECT *` as the table's own, the same as its query builder gives: for an
 * order or a condition the builder cannot say, such as `ORDER BY position, rowid`.
 *
 * @param table The table's description in the app's `schema.generated.ts`.
 */
export function readTableRows<table extends AnyTable>(
  table: table,
  result: DataManipulationResult,
): TableRow<table>[] {
  let source = getTableName(table)
  let definitions: [string, ColumnDefinition][] = Object.entries(getTableColumnDefinitions(table))
  return (result.rows ?? []).map(
    (row) =>
      Object.fromEntries(
        definitions.map(([column, definition]) => [
          column,
          readColumn(source, row, column, definition),
        ]),
      ) as TableRow<table>,
  )
}
