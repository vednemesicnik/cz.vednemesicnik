import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { TaskStore } from '../../data/tasks.server.ts'
import { notFound } from '../board-visit.tsx'
import { deletedMeanwhile } from './deletion-words.ts'
import { taskNumberOf } from './find-task.ts'

/** The list a step was made from. */
export type StepList = {
  /** The board's name, over a list of the tasks of more boards. */
  boardName?: string
  href: string
}

/**
 * Answers a step on a task that is not there: back on the list it was made from, saying that somebody
 * deleted the task meanwhile (`13g`), or a 404 where the number never had one or the step came from the
 * task's own page.
 */
export async function answerGone(
  context: Parameters<typeof flashToast>[0],
  tasks: TaskStore,
  boardId: string,
  written: string,
  list: StepList | null,
): Promise<Response> {
  let number = taskNumberOf(written)
  if (list === null || number === null) return notFound()
  if ((await tasks.whoDeleted(boardId, number)) === null) return notFound()
  let named = list.boardName === undefined ? `#${number}` : `${list.boardName} #${number}`
  flashToast(context, { message: deletedMeanwhile(named), tone: 'error' })
  return redirect(list.href, 303)
}
