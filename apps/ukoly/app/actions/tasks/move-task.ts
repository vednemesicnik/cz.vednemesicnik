import { createAction } from 'remix/router'

import type { MoveRequest } from '../../data/task-moves.server.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { TaskActionDependencies } from './controller.ts'
import { makeMove, sentVersion, visitTask } from './move-steps.tsx'

/** The moves that ask for nothing written, by the name of their route. */
const MOVES = {
  backlog: 'backlog',
  letGo: 'let-go',
  ready: 'ready',
  reopen: 'reopen',
  restore: 'restore',
  start: 'start',
  stop: 'stop',
  take: 'take',
} as const satisfies Partial<Record<keyof typeof routes.tasks, MoveRequest['move']>>

/**
 * A move of a task that only its button sends, for a member of the board; whether the task takes it
 * from them is the store's to say. A form the membership could not be checked for is offered again.
 */
export function createMoveTaskAction(
  name: keyof typeof MOVES,
  dependencies: TaskActionDependencies,
) {
  return createAction(routes.tasks[name], {
    middleware: [requirePerson()],
    async handler(context) {
      let form = context.get(FormData)
      let person = context.auth.identity
      let visit = await visitTask(context, person, dependencies, { form, text: null })
      if (!visit.ok) return visit.response
      let move = MOVES[name]
      let request =
        move === 'take' || move === 'let-go'
          ? { move }
          : { move, version: sentVersion(form, context.url) }
      return makeMove(context, visit, dependencies, request)
    },
  })
}
