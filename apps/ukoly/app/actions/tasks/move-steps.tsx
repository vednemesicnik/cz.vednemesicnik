import type { RemixNode } from 'remix/component'
import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Task } from '../../data/tasks.server.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { type BoardVisit, notFound, visitBoard } from '../board-visit.tsx'
import type { UnsureBoardPageProps } from '../unsure-board-page.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { findTask } from './find-task.ts'
import { flashRefusal } from './move-refusal.server.ts'
import { movedMessage, type PlainMoveRequest } from './move-words.ts'
import { VERSION_FIELD } from './public/task-form-fields.ts'
import { TaskPage } from './task-page.tsx'

/* What the actions that move a task share: who may, and what each result leads to. */

type VisitContext = Parameters<typeof visitBoard>[0]

/** A member of a board at one of its tasks. */
export type TaskVisit = {
  address: { key: string; number: string }
  board: BoardVisit
  ok: true
  person: SignedInPerson
  task: Task
}

/** The task at the address, for a member of its board alone. */
export async function visitTask(
  context: VisitContext & { params: { key: string; number: string } },
  person: SignedInPerson,
  { boards, tasks }: TaskActionDependencies,
  unsaved?: UnsureBoardPageProps['unsaved'],
): Promise<TaskVisit | { ok: false; response: Response }> {
  let { key, number } = context.params
  let board = await visitBoard(context, person, { boards, key, needs: 'member', unsaved })
  if (!board.ok) return board
  let task = await findTask(tasks, board.board.id, number)
  if (task === null) return { ok: false, response: notFound() }
  return { address: { key, number }, board, ok: true, person, task }
}

/** The version the person saw, from the form or from the address of a toast's action. */
export function sentVersion(form: FormData, { searchParams }: URL): number {
  return Number(form.get(VERSION_FIELD) ?? searchParams.get(VERSION_FIELD)) || 0
}

/**
 * Makes the move and answers it: with the task's page under the toast of `13b`, or the board's for
 * a cancelled task, which the toast can bring back. One that was refused leads to the task as it is
 * now with why (`13g`), and where the person wrote something (`written`), the page is the answer
 * itself, with the text for them to copy.
 */
export async function makeMove(
  context: VisitContext,
  { address, board, person, task }: TaskVisit,
  { boards, tasks }: TaskActionDependencies,
  request: PlainMoveRequest,
  written: RemixNode = null,
): Promise<Response> {
  let taskHref = routes.tasks.show.href(address)
  let result = await tasks.move(person.id, task.id, request, now())
  if (result.ok) {
    let isCancelled = request.move === 'cancel'
    flashToast(context, {
      action: isCancelled
        ? {
            action: `${routes.tasks.restore.href(address)}?${VERSION_FIELD}=${result.version}`,
            label: 'Obnovit',
          }
        : undefined,
      message: movedMessage(request.move, task.number, result),
      tone: 'neutral',
    })
    return redirect(isCancelled ? routes.board.href({ key: address.key }) : taskHref, 303)
  }
  if (result.reason === 'missing') return notFound()
  if (written === null) {
    flashRefusal(context, task.id)
    return redirect(taskHref, 303)
  }

  let current = await tasks.find(board.board.id, task.number)
  if (current === null) return notFound()
  return context.render(
    <TaskPage
      board={(await boards.findByKey(address.key)) ?? board.board}
      boards={board.boards}
      pageHref={taskHref}
      person={person}
      refusal={{ unsaved: written }}
      standing={board.standing}
      task={current}
    />,
    { status: 409 },
  )
}
