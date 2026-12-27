import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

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
