import type { Database } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { moveTo, type MoveTarget } from '@vednemesicnik/server-kit/order.server.ts'

import type { OrderedColumn } from '../domain/column-order.ts'
import { columnOrder, writeOrder } from './column-positions.server.ts'
import { boards, tasks } from './schema.generated.ts'

/** `changed` is a column whose order somebody changed first, or one the task has left. */
export type OrderResult = { ok: true } | { ok: false; reason: 'changed' | 'closed' | 'missing' }

/**
 * Moves a task within its column, from the order the person saw, or refuses it. The order belongs to
 * the column and not to the task, so the task keeps its version and its history says nothing of it.
 *
 * Whether the person is a member of the board is settled before, since a group's answer is not in
 * the database.
 */
export function orderTask(
  database: Database,
  taskId: string,
  column: OrderedColumn,
  seen: readonly string[],
  to: MoveTarget,
): Promise<OrderResult> {
  return oneAtATime(database, () =>
    database.transaction(async (transaction): Promise<OrderResult> => {
      let row = await transaction.find(tasks, taskId)
      if (row === null) return { ok: false, reason: 'missing' }
      let board = await transaction.find(boards, row.board_id)
      if (board === null || board.closed_at !== null) return { ok: false, reason: 'closed' }

      let order = moveTo(await columnOrder(transaction, board.id, column), seen, taskId, to)
      if (order === null) return { ok: false, reason: 'changed' }

      await writeOrder(transaction, order)
      return { ok: true }
    }),
  )
}
