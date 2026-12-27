import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow, type RowReader } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { ColumnState } from '../domain/board-columns.ts'
import type { SolverPerson } from '../domain/solver-filter.ts'
import { taskState } from '../domain/task-state.ts'

/** What a list says of a task, on a board (`11b`) or among a person's own (`16a`). */
export type BoardTask = {
  /** When it was finished; `null` while it is not. */
  doneAt: Temporal.Instant | null
  /** The last day on time, in Prague. */
  dueOn: Temporal.PlainDate | null
  id: string
  number: number
  /** In the order they took it on, by the name Google last gave or else by address. */
  solvers: SolverPerson[]
  state: ColumnState
  title: string
  /** What a step from the list is sent with, to tell that somebody was first. */
  version: number
}

/** The columns `readBoardTask()` reads. */
export const BOARD_TASK_COLUMNS = sql`tasks.id, tasks.number, tasks.title, tasks.due_on,
  tasks.ready_at, tasks.started_at, tasks.done_at, tasks.version`

/** The solvers of every task the condition on `tasks` takes, by the task's ID. */
export async function solversByTask(
  database: Database,
  condition: ReturnType<typeof sql>,
): Promise<ReadonlyMap<string, SolverPerson[]>> {
  let result = await database.exec(
    sql`SELECT solvers.task_id, people.id, people.display_name, people.email
      FROM solvers JOIN tasks ON tasks.id = solvers.task_id
        JOIN people ON people.id = solvers.person_id
      WHERE ${condition}
      ORDER BY solvers.taken_at, solvers.rowid`,
  )
  let solvers = new Map<string, SolverPerson[]>()
  for (let joined of result.rows ?? []) {
    let row = readRow('solvers', joined)
    let taskId = row.text('task_id')
    let solver = { id: row.text('id'), name: row.optionalText('display_name') || row.text('email') }
    solvers.set(taskId, [...(solvers.get(taskId) ?? []), solver])
  }
  return solvers
}

/** A task of a list from its row. The query leaves the cancelled out, since no list has them. */
export function readBoardTask(
  row: RowReader,
  solvers: ReadonlyMap<string, SolverPerson[]>,
): BoardTask {
  let dueOn = row.optionalText('due_on')
  let state = taskState({
    cancelledAt: null,
    doneAt: row.optionalText('done_at'),
    readyAt: row.optionalText('ready_at'),
    startedAt: row.optionalText('started_at'),
  })
  return {
    doneAt: row.optionalStamp('done_at'),
    dueOn: dueOn === null ? null : Temporal.PlainDate.from(dueOn),
    id: row.text('id'),
    number: row.integer('number'),
    solvers: solvers.get(row.text('id')) ?? [],
    state: state as ColumnState,
    title: row.text('title'),
    version: row.integer('version'),
  }
}
