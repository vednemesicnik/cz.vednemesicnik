import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { SolverPerson } from '../domain/solver-filter.ts'
import { stamp } from '../domain/time.ts'
import {
  BOARD_TASK_COLUMNS,
  type BoardTask,
  readBoardTask,
  solversByTask,
} from './task-rows.server.ts'

/**
 * The tasks a board shows, each column in its order: the backlog and _K řešení_ as people ordered
 * them, _Rozpracováno_ and _Hotovo_ the newest first. A cancelled task is not among them, nor one
 * finished before `doneSince`. Two queries, however many tasks there are.
 */
export async function boardTasks(
  database: Database,
  boardId: string,
  doneSince: Temporal.Instant,
): Promise<BoardTask[]> {
  let shown = sql`tasks.board_id = ${boardId} AND tasks.cancelled_at IS NULL
    AND (tasks.done_at IS NULL OR tasks.done_at >= ${stamp(doneSince)})`
  let [taskRows, solvers] = await Promise.all([
    /* Only the two columns people order hold a position. */
    database.exec(
      sql`SELECT ${BOARD_TASK_COLUMNS} FROM tasks
        WHERE ${shown}
        ORDER BY position, coalesce(done_at, started_at) DESC, number DESC`,
    ),
    solversByTask(database, shown),
  ])
  return (taskRows.rows ?? []).map((selected) => readBoardTask(readRow('tasks', selected), solvers))
}

/**
 * Everybody the history of some task on the board names, a solver who let go among them, since
 * taking a task on is in it. Nobody else of the people the app knows is told about here.
 */
export async function boardPeople(database: Database, boardId: string): Promise<SolverPerson[]> {
  let result = await database.exec(
    sql`SELECT DISTINCT people.id, people.display_name, people.email
      FROM task_events JOIN tasks ON tasks.id = task_events.task_id
        JOIN people ON people.id = task_events.person_id
      WHERE tasks.board_id = ${boardId}`,
  )
  return (result.rows ?? []).map((selected) => {
    let row = readRow('people', selected)
    return { id: row.text('id'), name: row.optionalText('display_name') || row.text('email') }
  })
}
