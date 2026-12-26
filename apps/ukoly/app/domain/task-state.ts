/** Where a task stands, one of the columns of its board or _Zrušeno_. */
export type TaskState = 'backlog' | 'cancelled' | 'done' | 'ready' | 'started'

/** The timestamps the state is read off; `null` for what has not happened or was taken back. */
export type TaskTimes = {
  cancelledAt: string | null
  doneAt: string | null
  readyAt: string | null
  startedAt: string | null
}

/**
 * The state of a task, by precedence and not by time (`architecture.md` § Data model): a cancelled
 * task keeps the timestamps it had.
 */
export function taskState({ cancelledAt, doneAt, readyAt, startedAt }: TaskTimes): TaskState {
  if (cancelledAt !== null) return 'cancelled'
  if (doneAt !== null) return 'done'
  if (startedAt !== null) return 'started'
  return readyAt === null ? 'backlog' : 'ready'
}

/** The states by the names their columns have. */
export const STATE_NAMES: Record<TaskState, string> = {
  backlog: 'Zásobník',
  cancelled: 'Zrušeno',
  done: 'Hotovo',
  ready: 'K řešení',
  started: 'Rozpracováno',
}
