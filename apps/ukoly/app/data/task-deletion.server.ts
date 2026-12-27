import type { Database } from 'remix/data-table'
import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { stamp } from '../domain/time.ts'
import { boards, deletedTasks, tasks } from './schema.generated.ts'

/** Which task to delete, on the version the person saw, and why. */
export type DeletionRequest = { reason: string; taskId: string; version: number }

/** `changed` is a task somebody changed first. */
export type DeletionResult = { ok: true } | { ok: false; reason: 'changed' | 'closed' | 'missing' }

/**
 * Deletes a task with its links, solvers and history, or refuses it. A line stays with the task's
 * number, who deleted it, when and why, and nothing of its content, in the tables or in the
 * database's files.
 *
 * Whether the person is an administrator is settled before, from the list each request reads anew.
 *
 * @param actorId The `id` of the person's row in `people`.
 */
export function deleteTask(
  database: Database,
  actorId: string,
  { reason, taskId, version }: DeletionRequest,
  when: Temporal.Instant,
): Promise<DeletionResult> {
  return oneAtATime(database, async () => {
    let result = await database.transaction(async (transaction): Promise<DeletionResult> => {
      let row = await transaction.find(tasks, taskId)
      if (row === null) return { ok: false, reason: 'missing' }
      let board = await transaction.find(boards, row.board_id)
      if (board === null || board.closed_at !== null) return { ok: false, reason: 'closed' }
      if (row.version !== version) return { ok: false, reason: 'changed' }

      await transaction.create(deletedTasks, {
        board_id: row.board_id,
        deleted_at: stamp(when),
        deleted_by: actorId,
        id: newRowId(),
        number: row.number,
        reason,
      })
      await transaction.delete(tasks, taskId)
      return { ok: true }
    })
    if (result.ok) await eraseDeletedRows(database)
    return result
  })
}

/** Whose row in `people` deleted the task that had this number, or `null` when none was deleted. */
export async function whoDeleted(
  database: Database,
  boardId: string,
  number: number,
): Promise<string | null> {
  let row = await database.findOne(deletedTasks, { where: { board_id: boardId, number } })
  return row === null ? null : row.deleted_by
}
