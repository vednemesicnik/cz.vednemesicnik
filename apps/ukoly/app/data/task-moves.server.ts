import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { moveTo } from '@vednemesicnik/server-kit/order.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { TaskEventContent, TaskEventKind } from '../domain/task-event.ts'
import { canMove, type TaskMove, takesMove } from '../domain/task-moves.ts'
import { type TaskState, taskState } from '../domain/task-state.ts'
import { stamp } from '../domain/time.ts'
import { columnOrder, endOfColumn, topOfBacklog, writeOrder } from './column-positions.server.ts'
import { boards, solvers, tasks, type TasksRow } from './schema.generated.ts'
import { recordTaskEvent } from './task-events.server.ts'

/**
 * Where a card was dropped in a column people order: its place there, counted from 0, and the ids of
 * the tasks the column had for the person, top to bottom.
 */
export type DropPlace = { seen: readonly string[]; to: number }

/**
 * A move as a form asks for it, on the version the person saw. Taking a task on and letting it go
 * carry none, since two people taking one at once are both right.
 */
export type MoveRequest =
  | { move: 'cancel'; reason: string | null; version: number }
  | { move: 'finish'; result: string | null; version: number }
  | { move: 'let-go' | 'take' }
  | { move: 'remove-solvers'; solverIds: readonly string[]; version: number }
  | {
      move: 'backlog' | 'ready' | 'reopen' | 'stop'
      /** Without one the task goes to the start of the backlog, or to the end of _K řešení_. */
      place?: DropPlace
      version: number
    }
  | { move: 'restore' | 'start'; version: number }

/**
 * `changed` is a task somebody changed first, one whose state does not allow the move, or an order
 * of the column it was dropped into that somebody changed first.
 */
export type MoveResult =
  | {
      /** Whether the move put a started task back to _K řešení_, having taken its last solver. */
      isBack: boolean
      ok: true
      /** How many people have the task after it. */
      solverCount: number
      version: number
      /** Whether anything was written; not where the task stood so already. */
      wasMade: boolean
    }
  | { ok: false; reason: 'changed' | 'closed' | 'missing' }

const EVENT_KINDS: Record<TaskMove, TaskEventKind> = {
  backlog: 'backlogged',
  cancel: 'cancelled',
  finish: 'done',
  'let-go': 'let_go',
  ready: 'readied',
  'remove-solvers': 'removed',
  reopen: 'reopened',
  restore: 'restored',
  start: 'started',
  stop: 'stopped',
  take: 'taken',
}

function stateOf(row: TasksRow): TaskState {
  return taskState({
    cancelledAt: row.cancelled_at,
    doneAt: row.done_at,
    readyAt: row.ready_at,
    startedAt: row.started_at,
  })
}

/** Who has the task, in the order they took it on. */
async function solverIdsOf(transaction: Database, taskId: string): Promise<string[]> {
  let result = await transaction.exec(
    sql`SELECT person_id FROM solvers WHERE task_id = ${taskId} ORDER BY taken_at, rowid`,
  )
  return (result.rows ?? []).map((row) => readRow('solvers', row).text('person_id'))
}

/** What the history keeps of the move. `lost` had the task until it. */
function eventOf(request: MoveRequest, lost: readonly string[]): TaskEventContent {
  switch (request.move) {
    case 'backlog':
      return { detail: { solverIds: [...lost] }, kind: 'backlogged' }
    case 'cancel':
      return { detail: { reason: request.reason, solverIds: [...lost] }, kind: 'cancelled' }
    case 'finish':
      return { detail: { result: request.result }, kind: 'done' }
    case 'remove-solvers':
      return { detail: { solverIds: [...lost] }, kind: 'removed' }
    default:
      return { detail: null, kind: EVENT_KINDS[request.move] } as TaskEventContent
  }
}

/** Who has the task once the move is made. */
function solversAfter(
  request: MoveRequest,
  actorId: string,
  before: readonly string[],
): readonly string[] {
  switch (request.move) {
    case 'backlog':
    case 'cancel':
      return []
    case 'let-go':
      return before.filter((id) => id !== actorId)
    case 'remove-solvers':
      return before.filter((id) => !request.solverIds.includes(id))
    case 'take':
      return before.includes(actorId) ? before : [...before, actorId]
    default:
      return before
  }
}

/** Where the task stands once the move is made: without its last solver nobody works on it. */
function stateAfter(move: TaskMove, before: TaskState, solverCount: number): TaskState {
  switch (move) {
    case 'backlog':
    case 'restore':
      return 'backlog'
    case 'cancel':
      return 'cancelled'
    case 'finish':
      return 'done'
    case 'ready':
    case 'reopen':
    case 'stop':
      return 'ready'
    case 'start':
      return 'started'
    case 'let-go':
    case 'remove-solvers':
      return before === 'started' && solverCount === 0 ? 'ready' : before
    case 'take':
      return before === 'backlog' ? 'ready' : before
  }
}

/**
 * The position a new state gives the task, `null` in a column time orders, or `changed` when the
 * column it was dropped into is not as the person saw it. A task dropped at a place gives every
 * task of the column a new position.
 */
async function positionAfter(
  transaction: Database,
  request: MoveRequest,
  { board_id: boardId, id }: TasksRow,
  after: TaskState,
): Promise<number | 'changed' | null> {
  if (after !== 'backlog' && after !== 'ready') return null
  let place = 'place' in request ? request.place : undefined
  if (place === undefined) {
    return after === 'ready'
      ? endOfColumn(transaction, boardId, true)
      : topOfBacklog(transaction, boardId)
  }
  let column = await columnOrder(transaction, boardId, after)
  let order = moveTo([...column, id], [...place.seen, id], id, place.to)
  if (order === null) return 'changed'
  await writeOrder(transaction, order, id)
  return order.indexOf(id) + 1
}

/**
 * The columns a new state changes, the task's place included. `ready_at` is stamped each time the
 * task comes to _K řešení_, since the page says since when it has been there.
 */
function columnsOf(
  request: MoveRequest,
  after: TaskState,
  position: number | null,
  at: string,
): Partial<TasksRow> {
  switch (after) {
    case 'backlog':
      return {
        cancel_reason: null,
        cancelled_at: null,
        done_at: null,
        done_note: null,
        position,
        ready_at: null,
        started_at: null,
      }
    case 'cancelled':
      return {
        cancel_reason: request.move === 'cancel' ? request.reason : null,
        cancelled_at: at,
        position,
      }
    case 'done':
      return { done_at: at, done_note: request.move === 'finish' ? request.result : null }
    case 'ready':
      return {
        done_at: null,
        done_note: null,
        position,
        ready_at: at,
        started_at: null,
      }
    case 'started':
      return { position, started_at: at }
  }
}

/**
 * What the request did when it is the one the task was last changed by, a form sent twice, or
 * `null` for any other. Of what it did, a report needs only whether the task went back to
 * _K řešení_ with the solvers it lost: they share one stamp then.
 */
async function sentBefore(
  transaction: Database,
  request: MoveRequest,
  actorId: string,
  row: TasksRow,
  had: readonly string[],
): Promise<{ isBack: boolean } | null> {
  if (!('version' in request) || row.version !== request.version + 1) return null
  let result = await transaction.exec(
    sql`SELECT at, kind, person_id FROM task_events WHERE task_id = ${row.id}
      ORDER BY rowid DESC LIMIT 1`,
  )
  let last = result.rows?.[0]
  if (last?.person_id !== actorId || last.kind !== EVENT_KINDS[request.move]) return null
  switch (request.move) {
    case 'finish':
      return row.done_note === request.result ? { isBack: false } : null
    case 'cancel':
      return row.cancel_reason === request.reason ? { isBack: false } : null
    case 'remove-solvers':
      if (request.solverIds.some((id) => had.includes(id))) return null
      return { isBack: had.length === 0 && row.ready_at === last.at }
    default:
      return { isBack: false }
  }
}

/**
 * Makes a move of a task with the event of it, or refuses it, in one transaction that reads the
 * task first. A move the task stands after already, by the same person, is no refusal: taking on a
 * task they have, and a form sent twice.
 *
 * Whether the person is a member of the board, and whether somebody taken off has left its group, is
 * settled before, since a group's answer is not in the database.
 */
export function moveTask(
  database: Database,
  actorId: string,
  taskId: string,
  request: MoveRequest,
  when: Temporal.Instant,
): Promise<MoveResult> {
  return oneAtATime(database, () =>
    database.transaction(async (transaction): Promise<MoveResult> => {
      let row = await transaction.find(tasks, taskId)
      if (row === null) return { ok: false, reason: 'missing' }
      let board = await transaction.find(boards, row.board_id)
      if (board === null || board.closed_at !== null) return { ok: false, reason: 'closed' }

      let { move } = request
      let state = stateOf(row)
      let had = await solverIdsOf(transaction, taskId)
      let isSolver = had.includes(actorId)
      let asItStands = {
        isBack: false,
        ok: true,
        solverCount: had.length,
        version: row.version,
        wasMade: false,
      } as const

      if (!('version' in request)) {
        if (!takesMove(move, state)) return { ok: false, reason: 'changed' }
        if (isSolver === (move === 'take')) return asItStands
      } else {
        let before = await sentBefore(transaction, request, actorId, row, had)
        if (before !== null) return { ...asItStands, ...before }
        if (row.version !== request.version || !canMove(move, state, isSolver)) {
          return { ok: false, reason: 'changed' }
        }
      }

      if (
        request.move === 'remove-solvers' &&
        (request.solverIds.length === 0 || !request.solverIds.every((id) => had.includes(id)))
      ) {
        return { ok: false, reason: 'changed' }
      }

      let have = solversAfter(request, actorId, had)
      let after = stateAfter(move, state, have.length)
      let columns: Partial<TasksRow> = {}
      if (after !== state) {
        let position = await positionAfter(transaction, request, row, after)
        if (position === 'changed') return { ok: false, reason: 'changed' }
        columns = columnsOf(request, after, position, stamp(when))
      }

      let lost = had.filter((id) => !have.includes(id))
      for (let personId of lost) {
        await transaction.delete(solvers, { person_id: personId, task_id: taskId })
      }
      if (have.length > had.length) {
        await transaction.create(solvers, {
          person_id: actorId,
          taken_at: stamp(when),
          task_id: taskId,
        })
      }

      await transaction.update(tasks, taskId, { ...columns, version: row.version + 1 })
      await recordTaskEvent(transaction, taskId, actorId, eventOf(request, lost), when)
      return {
        isBack: state === 'started' && after === 'ready' && move !== 'stop',
        ok: true,
        solverCount: have.length,
        version: row.version + 1,
        wasMade: true,
      }
    }),
  )
}
