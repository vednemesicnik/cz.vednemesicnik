import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

/** How many tasks of a board stand in each column where something is still to be done. */
export type BoardCounts = {
  backlog: number
  /** Those of `ready` nobody has taken on, as `isFree()` tells of one task. */
  free: number
  ready: number
  started: number
}

/**
 * The counts of these boards by their `id`, one query for all of them; a board with nothing to do
 * has zeros.
 */
export async function openCounts(
  database: Database,
  boardIds: readonly string[],
): Promise<Map<string, BoardCounts>> {
  if (boardIds.length === 0) return new Map()
  /* The columns are read off the timestamps in the order `taskState()` does. */
  let isReady = sql`tasks.started_at IS NULL AND tasks.ready_at IS NOT NULL`
  let result = await database.exec(
    sql`SELECT asked.value AS board_id,
        count(tasks.id) FILTER (WHERE tasks.started_at IS NOT NULL) AS started,
        count(tasks.id) FILTER (WHERE ${isReady}) AS ready,
        count(tasks.id) FILTER (WHERE ${isReady}
          AND NOT EXISTS (SELECT 1 FROM solvers WHERE solvers.task_id = tasks.id)) AS free,
        count(tasks.id) FILTER (
          WHERE tasks.started_at IS NULL AND tasks.ready_at IS NULL) AS backlog
      FROM json_each(${JSON.stringify(boardIds)}) AS asked
        LEFT JOIN tasks ON tasks.board_id = asked.value
          AND tasks.done_at IS NULL AND tasks.cancelled_at IS NULL
      GROUP BY asked.value`,
  )
  return new Map(
    (result.rows ?? []).map((selected) => {
      let row = readRow('tasks', selected)
      return [
        row.text('board_id'),
        {
          backlog: row.integer('backlog'),
          free: row.integer('free'),
          ready: row.integer('ready'),
          started: row.integer('started'),
        },
      ]
    }),
  )
}
