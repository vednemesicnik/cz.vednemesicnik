import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { OrderedColumn } from '../domain/column-order.ts'
import { tasks } from './schema.generated.ts'

/*
 * Where a task goes in the two columns people order, the backlog and _K řešení_ (`architecture.md`
 * § Data model). Both are read inside the transaction that takes the place.
 */

/** The position after the last task of the backlog, or of the tasks that are ready. */
export async function endOfColumn(
  transaction: Database,
  boardId: string,
  isReady: boolean,
): Promise<number> {
  let result = await transaction.exec(
    sql`SELECT coalesce(max(position), 0) + 1 AS next FROM tasks
      WHERE board_id = ${boardId} AND (ready_at IS NOT NULL) = ${isReady ? 1 : 0}`,
  )
  return readRow('tasks', result.rows?.[0] ?? {}).integer('next')
}

/** The position before the first task of the backlog, for one that goes back there. */
export async function topOfBacklog(transaction: Database, boardId: string): Promise<number> {
  let result = await transaction.exec(
    sql`SELECT coalesce(min(position), 1) - 1 AS top FROM tasks
      WHERE board_id = ${boardId} AND ready_at IS NULL`,
  )
  return readRow('tasks', result.rows?.[0] ?? {}).integer('top')
}

/** The ids of the tasks in a column, in the order its board shows them. */
export async function columnOrder(
  transaction: Database,
  boardId: string,
  column: OrderedColumn,
): Promise<string[]> {
  let result = await transaction.exec(
    sql`SELECT id FROM tasks
      WHERE board_id = ${boardId} AND (ready_at IS NOT NULL) = ${column === 'ready' ? 1 : 0}
        AND started_at IS NULL AND done_at IS NULL AND cancelled_at IS NULL
      ORDER BY position, number DESC`,
  )
  return (result.rows ?? []).map((row) => readRow('tasks', row).text('id'))
}

/**
 * Gives the tasks of a column the positions 1…n in this order.
 *
 * @param coming The task that only comes to the column, whose own move writes its position with its
 *   state: a task that is started has none.
 */
export async function writeOrder(
  transaction: Database,
  order: readonly string[],
  coming?: string,
): Promise<void> {
  for (let [index, id] of order.entries()) {
    if (id === coming) continue
    await transaction.update(tasks, id, { position: index + 1 })
  }
}
