import { isFree } from './board-columns.ts'
import type { TaskState } from './task-state.ts'

/**
 * What a member can do with a task beside editing it (`product.md` § States). `remove-solvers`
 * takes off people who have left the group (`solver-removal.ts`).
 */
export type TaskMove =
  | 'backlog'
  | 'cancel'
  | 'finish'
  | 'let-go'
  | 'ready'
  | 'remove-solvers'
  | 'reopen'
  | 'restore'
  | 'start'
  | 'stop'
  | 'take'

/** Whose a move is: a solver's, that of somebody who is not one, or any member's. */
type Mover = 'member' | 'newcomer' | 'solver'

const MOVES: Record<TaskMove, { by: Mover; from: readonly TaskState[] }> = {
  backlog: { by: 'member', from: ['ready'] },
  cancel: { by: 'member', from: ['backlog', 'ready', 'started'] },
  finish: { by: 'solver', from: ['started'] },
  'let-go': { by: 'solver', from: ['ready', 'started'] },
  ready: { by: 'member', from: ['backlog'] },
  'remove-solvers': { by: 'member', from: ['ready', 'started'] },
  reopen: { by: 'member', from: ['done'] },
  restore: { by: 'member', from: ['cancelled'] },
  start: { by: 'solver', from: ['ready'] },
  stop: { by: 'solver', from: ['started'] },
  take: { by: 'newcomer', from: ['backlog', 'ready', 'started'] },
}

/** Whether a task in this state takes the move, whoever makes it. */
export function takesMove(move: TaskMove, state: TaskState): boolean {
  return MOVES[move].from.includes(state)
}

/**
 * Whether a member of the board may make the move. The task's page and its card offer by it what
 * the store's transaction then checks by it, so none of them knows a rule the others do not.
 *
 * @param isSolver Whether the member has the task.
 */
export function canMove(move: TaskMove, state: TaskState, isSolver: boolean): boolean {
  let { by } = MOVES[move]
  return takesMove(move, state) && (by === 'member' || isSolver === (by === 'solver'))
}

/** What a list of tasks offers a member: the board (`11b`) and _Moje úkoly_ (`16a`). */
export type NextStep = Extract<TaskMove, 'finish' | 'start' | 'take'>

/**
 * The member's next step with a task, or `null` for none. One somebody else has can be joined, but
 * only from its page, where everybody who has it is named.
 */
export function nextStep(
  { solvers, state }: { solvers: readonly { id: string }[]; state: TaskState },
  personId: string,
): NextStep | null {
  if (isFree({ solvers, state })) return 'take'
  let isSolver = solvers.some(({ id }) => id === personId)
  if (canMove('start', state, isSolver)) return 'start'
  return canMove('finish', state, isSolver) ? 'finish' : null
}
