import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { CalloutReturned } from '@vednemesicnik/ui/public/callout-returned/component.tsx'

import { checkOutcome } from '../../domain/outcome-text.ts'
import { now } from '../../domain/time.ts'
import { requirePerson, type SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { type BoardVisit, notFound, visitBoard } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { DELETION_REASON_MISSING, deletedMessage } from './deletion-words.ts'
import { findTask, taskNumberOf } from './find-task.ts'
import { answerGone } from './gone-task.server.ts'
import { renderRefused, sentVersion, type TaskVisit, type VisitContext } from './move-steps.tsx'
import { REASON_TOO_LONG, UNSAVED_REASON } from './move-words.ts'
import { OUTCOME_FIELD } from './public/task-form-fields.ts'
import { renderQuestion } from './render-question.tsx'

/**
 * The board at the address, for an administrator alone, whether or not they are in its group. To
 * anybody else nothing is there.
 */
async function visitAsAdministrator(
  context: VisitContext,
  person: SignedInPerson,
  { boards }: TaskActionDependencies,
  key: string,
): Promise<BoardVisit | { ok: false; response: Response }> {
  if (!person.isAdmin) return { ok: false, response: notFound() }
  return visitBoard(context, person, { boards, key, needs: 'reader' })
}

/**
 * The question before a task is deleted, over its page (`14d`). On a closed board nobody deletes, so
 * the page is shown without it.
 */
export function createAskDeleteTaskAction(dependencies: TaskActionDependencies) {
  return createAction(routes.tasks.askDelete, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let address = context.params
      let board = await visitAsAdministrator(context, person, dependencies, address.key)
      if (!board.ok) return board.response
      let task = await findTask(dependencies.tasks, board.board.id, address.number)
      if (task === null) return notFound()
      if (board.board.closedAt !== null) return redirect(routes.tasks.show.href(address))
      let visit: TaskVisit = { address, board, ok: true, person, task }
      return renderQuestion(context, visit, dependencies, { move: 'delete' })
    },
  })
}

/**
 * _Smazat úkol_, which leads to the board. The reason has to be written; without it the dialog comes
 * back. A task somebody changed first and one whose board was closed stay, and the reason is
 * handed back. The same form sent twice ends as one sent once.
 */
export function createDeleteTaskAction(dependencies: TaskActionDependencies) {
  let { tasks } = dependencies
  return createAction(routes.tasks.delete, {
    middleware: [requirePerson()],
    async handler(context) {
      let form = context.get(FormData)
      let person = context.auth.identity
      let address = context.params
      let boardHref = routes.board.href({ key: address.key })
      let board = await visitAsAdministrator(context, person, dependencies, address.key)
      if (!board.ok) return board.response

      function answerDeleted(number: number): Response {
        flashToast(context, { message: deletedMessage(number), tone: 'neutral' })
        return redirect(boardHref, 303)
      }

      async function answerMissing(boardId: string): Promise<Response> {
        let number = taskNumberOf(address.number)
        if (number !== null && (await tasks.whoDeleted(boardId, number)) === person.id) {
          return answerDeleted(number)
        }
        return answerGone(context, tasks, boardId, address.number, { href: boardHref })
      }

      let task = await findTask(tasks, board.board.id, address.number)
      if (task === null) return answerMissing(board.board.id)

      let text = String(form.get(OUTCOME_FIELD) ?? '')
      let refusal = {
        isDeletion: true,
        unsaved:
          text.trim() === '' ? undefined : (
            <CalloutReturned label={UNSAVED_REASON}>{text.trim()}</CalloutReturned>
          ),
      }
      let visit: TaskVisit = { address, board, ok: true, person, task }
      let version = sentVersion(form, context.url)
      if (board.board.closedAt !== null || task.version !== version) {
        return renderRefused(context, visit, dependencies, refusal)
      }

      let check = checkOutcome(text)
      if (!check.ok || check.text === null) {
        let error = check.ok ? DELETION_REASON_MISSING : REASON_TOO_LONG
        let question = { move: 'delete' as const, refused: { error, text, version } }
        return renderQuestion(context, visit, dependencies, question, 400)
      }

      let request = { reason: check.text, taskId: task.id, version }
      let result = await tasks.delete(person.id, request, now())
      if (result.ok) return answerDeleted(task.number)
      return result.reason === 'missing'
        ? answerMissing(board.board.id)
        : renderRefused(context, visit, dependencies, refusal)
    },
  })
}
