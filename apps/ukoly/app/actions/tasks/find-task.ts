import type { Task, TaskStore } from '../../data/tasks.server.ts'

/** The number an address names a task by, or `null` for no number. */
export function taskNumberOf(written: string): number | null {
  return /^[1-9]\d{0,8}$/.test(written) ? Number(written) : null
}

/** The task of a board by the number its address names it by, or `null` for none, or no number. */
export async function findTask(
  tasks: TaskStore,
  boardId: string,
  written: string,
): Promise<Task | null> {
  let number = taskNumberOf(written)
  return number === null ? null : tasks.find(boardId, number)
}
