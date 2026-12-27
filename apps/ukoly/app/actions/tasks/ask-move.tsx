import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'

import { removableSolvers } from '../../domain/solver-removal.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { TaskActionDependencies } from './controller.ts'
import { isAskable, visitTask } from './move-steps.tsx'
import { TaskPage } from './task-page.tsx'

const QUESTIONS = {
  askBacklog: 'backlog',
  askCancel: 'cancel',
  askFinish: 'finish',
  askRemoveSolvers: 'remove-solvers',
} as const

/**
 * The question before a move, over the task's page. A task that does not take the move from the
 * person, one nobody would lose by going back to the backlog and one with nobody to take off are
 * shown without it.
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
      let { address, board, task } = visit
      let move = QUESTIONS[name]
      let isAboutNobody =
        (move === 'backlog' && task.solvers.length === 0) ||
        (move === 'remove-solvers' && removableSolvers(task.solvers, person.id).length === 0)
      if (!isAskable(move, visit) || isAboutNobody) {
        return redirect(routes.tasks.show.href(address))
      }
      return context.render(
        <TaskPage
          board={board.board}
          boards={board.boards}
          person={person}
          question={{ move }}
          standing={board.standing}
          task={task}
        />,
      )
    },
  })
}
