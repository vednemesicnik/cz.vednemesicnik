import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { ColumnState } from '../domain/board-columns.ts'
import type { SolverPerson } from '../domain/solver-filter.ts'
import { taskState } from '../domain/task-state.ts'
import { stamp } from '../domain/time.ts'

/** What a card of a board says of a task (`11b`). */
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
  /** What a step from the card is sent with, to tell that somebody was first. */
  version: number
}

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
  let [taskRows, solverRows] = await Promise.all([
    /* Only the two columns people order hold a position. */
    database.exec(
      sql`SELECT id, number, title, due_on, ready_at, started_at, done_at, version FROM tasks
        WHERE ${shown}
        ORDER BY position, coalesce(done_at, started_at) DESC, number DESC`,
    ),
    database.exec(
      sql`SELECT solvers.task_id, people.id, people.display_name, people.email
        FROM solvers JOIN tasks ON tasks.id = solvers.task_id
          JOIN people ON people.id = solvers.person_id
        WHERE ${shown}
        ORDER BY solvers.taken_at, solvers.rowid`,
    ),
  ])

  let solvers = new Map<string, BoardTask['solvers']>()
  for (let joined of solverRows.rows ?? []) {
    let row = readRow('solvers', joined)
    let taskId = row.text('task_id')
    let solver = { id: row.text('id'), name: row.optionalText('display_name') || row.text('email') }
    solvers.set(taskId, [...(solvers.get(taskId) ?? []), solver])
  }

  return (taskRows.rows ?? []).flatMap((selected) => {
    let row = readRow('tasks', selected)
    let dueOn = row.optionalText('due_on')
    let state = taskState({
      cancelledAt: null,
      doneAt: row.optionalText('done_at'),
      readyAt: row.optionalText('ready_at'),
      startedAt: row.optionalText('started_at'),
    })
    if (state === 'cancelled') return []
    return {
      doneAt: row.optionalStamp('done_at'),
      dueOn: dueOn === null ? null : Temporal.PlainDate.from(dueOn),
      id: row.text('id'),
      number: row.integer('number'),
      solvers: solvers.get(row.text('id')) ?? [],
      state,
      title: row.text('title'),
      version: row.integer('version'),
    }
  })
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
