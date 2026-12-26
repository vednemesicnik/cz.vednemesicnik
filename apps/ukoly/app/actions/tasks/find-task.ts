import type { Task, TaskStore } from '../../data/tasks.server.ts'

/** The task of a board by the number its address names it by, or `null` for none, or no number. */
export async function findTask(
  tasks: TaskStore,
  boardId: string,
  number: string,
): Promise<Task | null> {
  return /^[1-9]\d{0,8}$/.test(number) ? tasks.find(boardId, Number(number)) : null
}
