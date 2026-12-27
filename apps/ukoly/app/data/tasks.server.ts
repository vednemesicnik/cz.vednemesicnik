import { createHash } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import type { MoveTarget } from '@vednemesicnik/server-kit/order.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { TaskContent } from '../domain/public/task-form.ts'
import type { OrderedColumn } from '../domain/column-order.ts'
import type { MyTask } from '../domain/my-tasks.ts'
import type { SolverPerson } from '../domain/solver-filter.ts'
import { editedDetail } from '../domain/task-event.ts'
import { type TaskState, taskState } from '../domain/task-state.ts'
import { parseStamp, stamp } from '../domain/time.ts'
import { archivedTasks, type ArchivePart, type ArchiveRequest } from './archived-tasks.server.ts'
import { type BoardCounts, openCounts } from './board-counts.server.ts'
import { boardPeople, boardTasks } from './board-tasks.server.ts'
import { endOfColumn } from './column-positions.server.ts'
import { boards, people, taskLinks, tasks, type TasksRow } from './schema.generated.ts'
import { tasksOfSolver } from './solver-tasks.server.ts'
import {
  type DeletionActor,
  type DeletionRequest,
  type DeletionResult,
  deleteTask,
  whoDeleted,
} from './task-deletion.server.ts'
import { recordTaskEvent, type TaskEvent, taskHistory } from './task-events.server.ts'
import { type MoveRequest, type MoveResult, moveTask } from './task-moves.server.ts'
import { type OrderResult, orderTask } from './task-order.server.ts'
import type { BoardTask } from './task-rows.server.ts'

/**
 * The tasks of the boards (`13a`, `15a`), each named by its board and its number there.
 *
 * Every change is one transaction with the event the history shows of it. A closed board takes
 * none, checked inside that transaction. Who may change a task is settled before the store is
 * asked, since a group's answer is not in the database.
 */
export type Task = {
  addedAt: Temporal.Instant
  /** Who added it, by the name Google last gave or else by address. */
  addedBy: string
  /** Why it was cancelled, when somebody wrote it. */
  cancelReason: string | null
  description: string | null
  /** The last day on time, in Prague. */
  dueOn: Temporal.PlainDate | null
  /** The newest first. */
  history: TaskEvent[]
  id: string
  links: { label: string | null; url: string }[]
  number: number
  /** What came of it, when somebody wrote it. */
  result: string | null
  /** In the order they took it on. */
  solvers: { id: string; name: string; since: Temporal.Instant }[]
  state: TaskState
  /** Since when the task has been in its state. */
  stateSince: Temporal.Instant
  title: string
  /** Raised by every change but one of order, for a form to carry. */
  version: number
}

/** What a member adds a task with. */
export type TaskDraft = TaskContent & {
  /** The form's one-time key: the same form sent again answers with the task of the first send. */
  formKey: string
  /** Straight to _K řešení_ rather than to the backlog. */
  isReady: boolean
}

export type AddResult = { number: number; ok: true } | { ok: false; reason: 'closed' }

/** `changed` is a version older than the task's, which somebody changed first. */
export type EditResult =
  | { isChanged: boolean; ok: true }
  | { ok: false; reason: 'cancelled' | 'changed' | 'closed' | 'missing' }

export type TaskStore = {
  /**
   * Adds a task at the end of its column, under the board's next number, once for each form.
   *
   * @param actorId The `id` of the person's row in `people`.
   */
  add(
    actorId: string,
    boardId: string,
    draft: TaskDraft,
    when: Temporal.Instant,
  ): Promise<AddResult>
  /** How many tasks each board has, whatever their state; a board without any is not there. */
  countByBoard(): Promise<Map<string, number>>
  /** What waits on each of these boards, by the board's `id` (`10d`). */
  countOpen(boardIds: readonly string[]): Promise<Map<string, BoardCounts>>
  /**
   * Deletes a task for good and leaves a line of it (`14d`), or refuses it.
   *
   * @param actorId The `id` of the administrator's row in `people`.
   */
  delete(
    actor: DeletionActor,
    request: DeletionRequest,
    when: Temporal.Instant,
  ): Promise<DeletionResult>
  /**
   * Writes the task's content over, where it still has the version the person saw. What the task
   * holds already writes nothing and is no refusal, so a form sent twice is saved once.
   *
   * @param actorId The `id` of the person's row in `people`.
   */
  edit(
    actorId: string,
    taskId: string,
    version: number,
    content: TaskContent,
    when: Temporal.Instant,
  ): Promise<EditResult>
  find(boardId: string, number: number): Promise<Task | null>
  /** A page of a board's archive (`17a`), the newest first. */
  listArchived(boardId: string, request: ArchiveRequest): Promise<ArchivePart>
  /**
   * What a board shows, each column in its order.
   *
   * @param doneSince A task finished before it is in the archive alone.
   */
  listOnBoard(boardId: string, doneSince: Temporal.Instant): Promise<BoardTask[]>
  /**
   * The tasks a person solves on these boards that are neither done nor cancelled, in the order they
   * took them on.
   *
   * @param personId The `id` of the person's row in `people`.
   */
  listOfSolver(personId: string, boardIds: readonly string[]): Promise<MyTask[]>
  /**
   * Makes a move of a task (`13b`), or refuses it, with the event of it.
   *
   * @param actorId The `id` of the person's row in `people`.
   */
  move(
    actorId: string,
    taskId: string,
    request: MoveRequest,
    when: Temporal.Instant,
  ): Promise<MoveResult>
  /**
   * Moves a task within the column it is in (`12a`), or refuses it.
   *
   * @param seen The ids of the column's tasks in the order the person saw.
   */
  order(
    taskId: string,
    column: OrderedColumn,
    seen: readonly string[],
    to: MoveTarget,
  ): Promise<OrderResult>
  /** Everybody the history of some task on the board names. */
  peopleOfBoard(boardId: string): Promise<SolverPerson[]>
  /** The `id` of who deleted the task that had this number, or `null` when none was deleted. */
  whoDeleted(boardId: string, number: number): Promise<string | null>
}

/** The events that put a task to the backlog; `restored` only where it comes back there. */
const TO_BACKLOG: readonly TaskEvent['kind'][] = ['backlogged', 'created', 'restored']

/** A timestamp the store itself wrote. */
function instantOf(value: string): Temporal.Instant {
  let instant = parseStamp(value)
  if (instant === null) throw new Error('A timestamp of a task is not a stamp.')
  return instant
}

/** What one send of the form is known by, when the same one comes again. */
function formHash({ description, dueOn, formKey, isReady, links, title }: TaskDraft): string {
  let written = [
    formKey,
    title,
    description,
    links.map(({ label, url }) => [label, url]),
    dueOn,
    isReady,
  ]
  return createHash('sha256').update(JSON.stringify(written)).digest('hex')
}

/** Since when a task has been in its state: the backlog has no timestamp of its own. */
function stateSince(
  row: TasksRow,
  state: TaskState,
  history: readonly TaskEvent[],
): Temporal.Instant {
  let reached = {
    backlog: null,
    cancelled: row.cancelled_at,
    done: row.done_at,
    ready: row.ready_at,
    started: row.started_at,
  }[state]
  if (reached !== null) return instantOf(reached)
  return history.find(({ kind }) => TO_BACKLOG.includes(kind))?.at ?? instantOf(row.created_at)
}

/** The links of a task, in the order they were written. */
async function linksOf(database: Database, taskId: string): Promise<Task['links']> {
  let rows = await database.findMany(taskLinks, {
    orderBy: ['position', 'asc'],
    where: { task_id: taskId },
  })
  return rows.map(({ label, url }) => ({ label, url }))
}

async function writeLinks(
  transaction: Database,
  taskId: string,
  links: Task['links'],
): Promise<void> {
  for (let [index, { label, url }] of links.entries()) {
    await transaction.create(taskLinks, {
      id: newRowId(),
      label,
      position: index + 1,
      task_id: taskId,
      url,
    })
  }
}

/** Who has the task, in the order they took it on. */
async function solversOf(database: Database, taskId: string): Promise<Task['solvers']> {
  let result = await database.exec(
    sql`SELECT solvers.taken_at, people.id, people.display_name, people.email
      FROM solvers JOIN people ON people.id = solvers.person_id
      WHERE solvers.task_id = ${taskId}
      ORDER BY solvers.taken_at, solvers.rowid`,
  )
  return (result.rows ?? []).map((joined) => {
    let row = readRow('solvers', joined)
    return {
      id: row.text('id'),
      name: row.optionalText('display_name') || row.text('email'),
      since: row.stamp('taken_at'),
    }
  })
}

export function createTaskStore(database: Database): TaskStore {
  return {
    add(actorId, boardId, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<AddResult> => {
          let earlier = await transaction.findOne(tasks, {
            where: { board_id: boardId, created_by: actorId, form_hash: formHash(draft) },
          })
          if (earlier !== null) return { number: earlier.number, ok: true }

          let board = await transaction.find(boards, boardId)
          if (board === null || board.closed_at !== null) return { ok: false, reason: 'closed' }

          let id = newRowId()
          let number = board.next_number
          await transaction.update(boards, board.id, { next_number: number + 1 })
          await transaction.create(tasks, {
            board_id: board.id,
            created_at: stamp(when),
            created_by: actorId,
            description: draft.description,
            due_on: draft.dueOn,
            form_hash: formHash(draft),
            id,
            number,
            position: await endOfColumn(transaction, board.id, draft.isReady),
            ready_at: draft.isReady ? stamp(when) : null,
            title: draft.title,
          })
          await writeLinks(transaction, id, draft.links)
          await recordTaskEvent(
            transaction,
            id,
            actorId,
            { detail: { isReady: draft.isReady }, kind: 'created' },
            when,
          )
          return { number, ok: true }
        }),
      )
    },

    async countByBoard() {
      let result = await database.exec(
        sql`SELECT board_id, count(*) AS count FROM tasks GROUP BY board_id`,
      )
      return new Map(
        (result.rows ?? []).map((joined) => {
          let row = readRow('tasks', joined)
          return [row.text('board_id'), row.integer('count')]
        }),
      )
    },

    countOpen: (boardIds) => openCounts(database, boardIds),

    delete: (actor, request, when) => deleteTask(database, actor, request, when),

    edit(actorId, taskId, version, content, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<EditResult> => {
          let row = await transaction.find(tasks, taskId)
          if (row === null) return { ok: false, reason: 'missing' }
          let board = await transaction.find(boards, row.board_id)
          if (board === null || board.closed_at !== null) return { ok: false, reason: 'closed' }
          if (row.cancelled_at !== null) return { ok: false, reason: 'cancelled' }

          let before: TaskContent = {
            description: row.description,
            dueOn: row.due_on,
            links: await linksOf(transaction, taskId),
            title: row.title,
          }
          let detail = editedDetail(before, content)
          if (detail === null) return { isChanged: false, ok: true }
          if (row.version !== version) return { ok: false, reason: 'changed' }

          /* Before the version, so nobody reads the new one with the old links. */
          if (detail.changed.includes('links')) {
            await transaction.deleteMany(taskLinks, { where: { task_id: taskId } })
            await writeLinks(transaction, taskId, content.links)
          }
          await transaction.update(tasks, taskId, {
            description: content.description,
            due_on: content.dueOn,
            title: content.title,
            version: version + 1,
          })
          await recordTaskEvent(transaction, taskId, actorId, { detail, kind: 'edited' }, when)
          return { isChanged: true, ok: true }
        }),
      )
    },

    async find(boardId, number) {
      let row = await database.findOne(tasks, { where: { board_id: boardId, number } })
      if (row === null) return null

      let [author, links, solvers, history] = await Promise.all([
        database.find(people, row.created_by),
        linksOf(database, row.id),
        solversOf(database, row.id),
        taskHistory(database, row.id),
      ])
      let state = taskState({
        cancelledAt: row.cancelled_at,
        doneAt: row.done_at,
        readyAt: row.ready_at,
        startedAt: row.started_at,
      })
      return {
        addedAt: instantOf(row.created_at),
        addedBy: author?.display_name || (author?.email ?? ''),
        cancelReason: row.cancel_reason,
        description: row.description,
        dueOn: row.due_on === null ? null : Temporal.PlainDate.from(row.due_on),
        history,
        id: row.id,
        links,
        number: row.number,
        result: row.done_note,
        solvers,
        state,
        stateSince: stateSince(row, state, history),
        title: row.title,
        version: row.version,
      }
    },

    listArchived: (boardId, request) => archivedTasks(database, boardId, request),

    listOnBoard: (boardId, doneSince) => boardTasks(database, boardId, doneSince),

    listOfSolver: (personId, boardIds) => tasksOfSolver(database, personId, boardIds),

    move: (actorId, taskId, request, when) => moveTask(database, actorId, taskId, request, when),

    order: (taskId, column, seen, to) => orderTask(database, taskId, column, seen, to),

    peopleOfBoard: (boardId) => boardPeople(database, boardId),

    whoDeleted: (boardId, number) => whoDeleted(database, boardId, number),
  }
}
