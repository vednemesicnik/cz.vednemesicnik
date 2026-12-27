import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'

import { canMove } from '../../domain/task-moves.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { TaskActionDependencies } from './controller.ts'
import { visitTask } from './move-steps.tsx'
import { TaskPage } from './task-page.tsx'

const QUESTIONS = { askBacklog: 'backlog', askCancel: 'cancel', askFinish: 'finish' } as const

/**
 * The question before a move, over the task's page. A task that does not take the move from the
 * person, and one nobody would lose by going back to the backlog, is shown without it.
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
      let isSolver = task.solvers.some(({ id }) => id === person.id)
      if (
        board.board.closedAt !== null ||
        !canMove(move, task.state, isSolver) ||
        (move === 'backlog' && task.solvers.length === 0)
      ) {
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
