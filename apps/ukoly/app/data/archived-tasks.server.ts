import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { folded } from '@vednemesicnik/server-kit/folded.ts'
import { listPage } from '@vednemesicnik/server-kit/list-pages.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { ARCHIVE_PAGE_SIZE, inNameOrder } from '../domain/archive.ts'
import { solversByTask } from './task-rows.server.ts'

/** A task of a board's archive (`17a`), by when it was finished or cancelled. */
export type ArchivedTask = {
  /** The day it is listed by: when it was finished or cancelled. */
  at: Temporal.Instant
  number: number
  /** Who has a finished task, or who had a cancelled one until then, by name. */
  solvers: string[]
  state: 'cancelled' | 'done'
  /** What came of it, or why it was cancelled, whole, when somebody wrote it. */
  text: string | null
  title: string
}

/** What the archive has of a task an administrator deleted, by when they did. */
export type DeletedTask = {
  /** The day it is listed by. */
  at: Temporal.Instant
  /** Who deleted it. */
  deletedBy: string
  number: number
  state: 'deleted'
  /** Why, whole. */
  text: string
}

/** One page of the archive. */
export type ArchivePart = {
  /** Whether the board's _Hotovo_ still holds a task, which comes to the archive later. */
  hasDoneOnBoard: boolean
  /** Whether a task of the board was deleted; a search leaves those out, since they have no title. */
  hasDeleted: boolean
  /** Whether the archive holds a task with a title to be searched by, whatever was searched for. */
  hasTasks: boolean
  /** How many rows the archive has, or how many of its tasks the search found. */
  found: number
  /** The page shown, the last one where the page asked for is gone. */
  page: number
  pages: number
  rows: (ArchivedTask | DeletedTask)[]
}

export type ArchiveRequest = {
  /** A task finished since then is still on the board (`doneShownSince`). */
  doneSince: Temporal.Instant
  /** From 1. */
  page: number
  /** What to look for in the titles, whatever its case and diacritics; empty for every task. */
  query: string
}

/** Who had each of these cancelled tasks until it was cancelled, by the task's ID. */
async function solversOfCancelled(
  database: Database,
  taskIds: readonly string[],
): Promise<ReadonlyMap<string, string[]>> {
  /* A task restored and cancelled again has the event more than once, and the last one stays. */
  let result = await database.exec(
    sql`SELECT task_events.task_id, people.display_name, people.email
      FROM task_events JOIN json_each(task_events.detail, '$.solverIds') AS lost
        JOIN people ON people.id = lost.value
      WHERE task_events.rowid IN (
        SELECT max(rowid) FROM task_events
        WHERE kind = 'cancelled'
          AND task_id IN (SELECT value FROM json_each(${JSON.stringify(taskIds)}))
        GROUP BY task_id
      )`,
  )
  let solvers = new Map<string, string[]>()
  for (let joined of result.rows ?? []) {
    let row = readRow('task_events', joined)
    let taskId = row.text('task_id')
    let name = row.optionalText('display_name') || row.text('email')
    solvers.set(taskId, [...(solvers.get(taskId) ?? []), name])
  }
  return solvers
}

/** What is left of the board's deleted tasks. */
async function deletedTasks(database: Database, boardId: string): Promise<DeletedTask[]> {
  let result = await database.exec(
    sql`SELECT deleted_tasks.number, deleted_tasks.reason, deleted_tasks.deleted_at,
        people.display_name, people.email
      FROM deleted_tasks JOIN people ON people.id = deleted_tasks.deleted_by
      WHERE deleted_tasks.board_id = ${boardId}`,
  )
  return (result.rows ?? []).map((joined) => {
    let row = readRow('deleted_tasks', joined)
    return {
      at: row.stamp('deleted_at'),
      deletedBy: row.optionalText('display_name') || row.text('email'),
      number: row.integer('number'),
      state: 'deleted',
      text: row.text('reason'),
    }
  })
}

type Listed = { at: Temporal.Instant; number: number }

function byNewest(one: Listed, other: Listed): number {
  return Temporal.Instant.compare(other.at, one.at) || other.number - one.number
}

/**
 * A page of a board's archive, the newest first: every cancelled task, those finished before
 * `doneSince` and a line of each one an administrator deleted. Between it and the board no number is
 * missing but those of the tasks whose three years are over, and none is on both. A search looks in the titles, so it leaves the deleted ones out, and an archive with
 * no title is not searched. The titles are read whole for it, since SQLite does not fold diacritics.
 */
export async function archivedTasks(
  database: Database,
  boardId: string,
  { doneSince, page: asked, query }: ArchiveRequest,
): Promise<ArchivePart> {
  let [result, deleted] = await Promise.all([
    database.exec(
      sql`SELECT id, number, title, done_at, done_note, cancelled_at, cancel_reason FROM tasks
        WHERE board_id = ${boardId} AND (cancelled_at IS NOT NULL OR done_at IS NOT NULL)`,
    ),
    deletedTasks(database, boardId),
  ])
  let over = (result.rows ?? []).map((selected) => {
    let row = readRow('tasks', selected)
    let cancelledAt = row.optionalStamp('cancelled_at')
    return {
      at: cancelledAt ?? row.stamp('done_at'),
      id: row.text('id'),
      number: row.integer('number'),
      state: cancelledAt === null ? ('done' as const) : ('cancelled' as const),
      text: row.optionalText(cancelledAt === null ? 'done_note' : 'cancel_reason'),
      title: row.text('title'),
    }
  })
  let archived = over.filter(
    ({ at, state }) => state === 'cancelled' || Temporal.Instant.compare(at, doneSince) < 0,
  )
  let looked = folded(query)
  let isSearched = looked !== '' && archived.length > 0
  let found = [
    ...archived.filter(({ title }) => !isSearched || folded(title).includes(looked)),
    ...(isSearched ? [] : deleted),
  ].sort(byNewest)
  let { page, pages, shown } = listPage(found, asked, ARCHIVE_PAGE_SIZE)

  let shownIds = shown.flatMap((row) => (row.state === 'deleted' ? [] : [row.id]))
  let [solvers, lost] = await Promise.all([
    solversByTask(
      database,
      sql`tasks.id IN (SELECT value FROM json_each(${JSON.stringify(shownIds)}))`,
    ),
    solversOfCancelled(database, shownIds),
  ])
  return {
    found: found.length,
    hasDeleted: deleted.length > 0,
    hasDoneOnBoard: over.length > archived.length,
    hasTasks: archived.length > 0,
    page,
    pages,
    rows: shown.map((row) => {
      if (row.state === 'deleted') return row
      let { id, ...task } = row
      let names =
        task.state === 'cancelled'
          ? (lost.get(id) ?? [])
          : (solvers.get(id) ?? []).map(({ name }) => name)
      return { ...task, solvers: inNameOrder(names) }
    }),
  }
}
