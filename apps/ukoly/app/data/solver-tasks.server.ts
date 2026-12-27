import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { MyTask } from '../domain/my-tasks.ts'
import { BOARD_TASK_COLUMNS, readBoardTask, solversByTask } from './task-rows.server.ts'

/**
 * The tasks a person solves on these boards that are neither done nor cancelled, in the order they
 * took them on. Which boards those are is the caller's (`boardsOfMyTasks()`). Two queries, however
 * many tasks there are, and none without a board.
 */
export async function tasksOfSolver(
  database: Database,
  personId: string,
  boardIds: readonly string[],
): Promise<MyTask[]> {
  if (boardIds.length === 0) return []
  let mine = sql`tasks.done_at IS NULL AND tasks.cancelled_at IS NULL
    AND tasks.board_id IN (SELECT value FROM json_each(${JSON.stringify(boardIds)}))
    AND tasks.id IN (SELECT task_id FROM solvers WHERE person_id = ${personId})`
  let [taskRows, solvers] = await Promise.all([
    database.exec(
      sql`SELECT ${BOARD_TASK_COLUMNS}, boards.key AS board_key, boards.name AS board_name,
          own.taken_at
        FROM tasks JOIN boards ON boards.id = tasks.board_id
          JOIN solvers AS own ON own.task_id = tasks.id AND own.person_id = ${personId}
        WHERE ${mine}
        ORDER BY own.taken_at, own.rowid`,
    ),
    solversByTask(database, mine),
  ])
  return (taskRows.rows ?? []).map((selected) => {
    let row = readRow('tasks', selected)
    return {
      ...readBoardTask(row, solvers),
      board: { key: row.text('board_key'), name: row.text('board_name') },
      takenAt: row.stamp('taken_at'),
    }
  })
}
