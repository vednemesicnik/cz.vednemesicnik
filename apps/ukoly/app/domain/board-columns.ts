import type { TaskState } from './task-state.ts'

/** The columns of a board from left to right, as the work goes: every state but _Zrušeno_. */
export const COLUMN_STATES = ['backlog', 'ready', 'started', 'done'] as const satisfies TaskState[]

export type ColumnState = (typeof COLUMN_STATES)[number]

/** The tasks of a board column by column, each column in the order the tasks came in. */
export function inColumns<Task extends { state: ColumnState }>(
  tasks: readonly Task[],
): { state: ColumnState; tasks: Task[] }[] {
  return COLUMN_STATES.map((state) => ({
    state,
    tasks: tasks.filter((task) => task.state === state),
  }))
}

/**
 * Whether a task waits for somebody to take it on. One in the backlog has no solver either, but
 * nobody is asked to take it yet.
 */
export function isFree({ solvers, state }: { solvers: readonly unknown[]; state: TaskState }) {
  return state === 'ready' && solvers.length === 0
}
