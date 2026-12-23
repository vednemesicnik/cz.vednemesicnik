import type { AnyTable, DataManipulationResult, TableRow } from 'remix/data-table'
import { getTableName } from 'remix/data-table'

import {
  readRow,
  readTableRows,
  type RowReader,
} from '@vednemesicnik/server-kit/row-reader.server.ts'

/** Each row of a join as its table's own, with a reader of the columns the join adds to it. */
export function joinedRows<Table extends AnyTable>(
  table: Table,
  result: DataManipulationResult,
): { joined: RowReader; row: TableRow<Table> }[] {
  return (result.rows ?? []).flatMap((raw) =>
    readTableRows(table, { rows: [raw] }).map((row) => ({
      joined: readRow(getTableName(table), raw),
      row,
    })),
  )
}
