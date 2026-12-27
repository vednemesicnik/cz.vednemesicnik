import type { RemixNode } from 'remix/component'
import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Task } from '../../data/tasks.server.ts'
import { isDragged, type StepOrigin, stepOrigin } from '../../domain/step-return.ts'
import { canMove, type TaskMove } from '../../domain/task-moves.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { type BoardVisit, notFound, visitBoard } from '../board-visit.tsx'
import { flashMovedTask } from '../moved-task.server.ts'
import type { UnsureBoardPageProps } from '../unsure-board-page.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { findTask } from './find-task.ts'
import { flashRefusal } from './move-refusal.server.ts'
import { movedMessage, type PlainMoveRequest } from './move-words.ts'
import { originHref } from './origin-href.ts'
import { VERSION_FIELD } from './public/task-form-fields.ts'
import { TaskPage } from './task-page.tsx'
import { NOT_CHANGED } from './task-words.ts'

/* What the actions that move a task share: who may, and what each result leads to. */

export type VisitContext = Parameters<typeof visitBoard>[0]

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

/** Whether the person can be asked about the move, over the page it was asked from (`14a`–`14c`, `14e`). */
export function isAskable(move: TaskMove, { board, person, task }: TaskVisit): boolean {
  let isSolver = task.solvers.some(({ id }) => id === person.id)
  return board.board.closedAt === null && canMove(move, task.state, isSolver)
}

/** The version the person saw, from the form or from the address of a toast's action. */
export function sentVersion(form: FormData, { searchParams }: URL): number {
  return Number(form.get(VERSION_FIELD) ?? searchParams.get(VERSION_FIELD)) || 0
}

/**
 * Makes the move and answers it with the toast of `13b`: over the task's page, over the list for a
 * move made from it (`11c`, `16a`), or over the board for a cancelled task, which the toast can bring
 * back. A card dragged on the board stands there marked as changed, and the toast comes only where
 * a filter may leave it out of sight (`12b`). A move the task does not take is refused.
 */
export async function makeMove(
  context: VisitContext,
  visit: TaskVisit,
  dependencies: TaskActionDependencies,
  request: PlainMoveRequest,
  written: RemixNode = null,
): Promise<Response> {
  let { address, board, person, task } = visit
  let result = await dependencies.tasks.move(person.id, task.id, request, now())
  if (result.ok) {
    let isCancelled = request.move === 'cancel'
    let origin: StepOrigin | null = isCancelled
      ? { filter: 'all', list: 'board' }
      : stepOrigin(context.url.searchParams, person.id)
    if (isDragged(origin)) flashMovedTask(context, task.id)
    if (!isDragged(origin) || origin.filter !== 'all') {
      let named = `#${task.number}`
      flashToast(context, {
        action: isCancelled
          ? {
              action: `${routes.tasks.restore.href(address)}?${VERSION_FIELD}=${result.version}`,
              label: 'Obnovit',
            }
          : undefined,
        message: movedMessage(
          request.move,
          origin?.list === 'my' ? `${board.board.name} ${named}` : named,
          result,
        ),
        tone: 'neutral',
      })
    }
    return redirect(
      origin === null
        ? routes.tasks.show.href(address)
        : originHref(origin, address.key, person.id),
      303,
    )
  }
  return result.reason === 'missing'
    ? notFound()
    : refuseMove(context, visit, dependencies, written)
}

/**
 * Leads to the task as it is now with why it did not take the move (`13g`), or for a dragged card
 * to the board, where it stands as the board has it now (`12d`). Where the person wrote something,
 * the task's page is the answer itself, with the text for them to copy.
 */
export async function refuseMove(
  context: VisitContext,
  { address, board, person, task }: TaskVisit,
  { boards, tasks }: TaskActionDependencies,
  written: RemixNode,
): Promise<Response> {
  let taskHref = routes.tasks.show.href(address)
  let origin = stepOrigin(context.url.searchParams, person.id)
  if (written === null && isDragged(origin)) {
    return refuseDrag(context, originHref(origin, address.key, person.id))
  }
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

/** Leads a drag that was not saved back to its board, which says so (`12d`). */
export function refuseDrag(context: VisitContext, boardHref: string): Response {
  flashToast(context, { message: NOT_CHANGED, tone: 'error' })
  return redirect(boardHref, 303)
}
