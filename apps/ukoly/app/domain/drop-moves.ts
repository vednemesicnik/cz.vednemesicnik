import type { ColumnState } from './board-columns.ts'
import { canMove, type TaskMove } from './task-moves.ts'
import type { TaskState } from './task-state.ts'

/** A move a card makes by being dropped into another column (`12b`). */
export type DropMove = Extract<
  TaskMove,
  'backlog' | 'finish' | 'ready' | 'reopen' | 'start' | 'stop'
>

/* What puts a task into each column; a task takes one of them at most. */
const MOVES_INTO: Record<ColumnState, readonly DropMove[]> = {
  backlog: ['backlog'],
  done: ['finish'],
  ready: ['ready', 'stop', 'reopen'],
  started: ['start'],
}

/**
 * The move a member makes by dropping a task into the column, or `null` where the column does not
 * take it from them, its own included.
 *
 * @param isSolver Whether the member has the task.
 */
export function dropMove(
  state: TaskState,
  column: ColumnState,
  isSolver: boolean,
): DropMove | null {
  return MOVES_INTO[column].find((move) => canMove(move, state, isSolver)) ?? null
}
