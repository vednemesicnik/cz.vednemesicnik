import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'

import { removableSolvers } from '../../domain/solver-removal.ts'
import { stepOrigin } from '../../domain/step-return.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { TaskActionDependencies } from './controller.ts'
import { flashRefusal } from './move-refusal.server.ts'
import { isAskable, visitTask } from './move-steps.tsx'
import { renderQuestion } from './render-question.tsx'

const QUESTIONS = {
  askBacklog: 'backlog',
  askCancel: 'cancel',
  askFinish: 'finish',
  askRemoveSolvers: 'remove-solvers',
} as const

/**
 * The question before a move, over the page it was asked from. A task that does not take the move from the
 * person, one nobody would lose by going back to the backlog and one with nobody to take off are
 * shown without it. A list offers only what the task took when it was drawn, so there the
 * task's page says that it changed (`13g`), unless the task is done, which is what _Hotovo_ was for.
 */
export function createAskMoveAction(
  name: keyof typeof QUESTIONS,
  dependencies: TaskActionDependencies,
) {
  return createAction(routes.tasks[name], {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let visit = await visitTask(context, person, dependencies)
      if (!visit.ok) return visit.response
      let { address, task } = visit
      let move = QUESTIONS[name]
      let isAboutNobody =
        (move === 'backlog' && task.solvers.length === 0) ||
        (move === 'remove-solvers' && removableSolvers(task.solvers, person.id).length === 0)
      if (!isAskable(move, visit) || isAboutNobody) {
        let isFromList = stepOrigin(context.url.searchParams, person.id) !== null
        if (isFromList && task.state !== 'done') {
          flashRefusal(context, task.id)
        }
        return redirect(routes.tasks.show.href(address))
      }
      return renderQuestion(context, visit, dependencies, { move })
    },
  })
}
