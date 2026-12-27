import { createAction } from 'remix/router'

import type { DropPlace, MoveRequest } from '../../data/task-moves.server.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { TaskActionDependencies } from './controller.ts'
import { readDropPlace } from './drop-place.ts'
import { makeMove, sentVersion, visitTask } from './move-steps.tsx'
import type { PlainMoveRequest } from './move-words.ts'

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

function requestOf(
  move: (typeof MOVES)[keyof typeof MOVES],
  version: number,
  place: DropPlace | undefined,
): PlainMoveRequest {
  switch (move) {
    case 'let-go':
    case 'take':
      return { move }
    case 'restore':
    case 'start':
      return { move, version }
    default:
      return { move, place, version }
  }
}

/**
 * A move of a task that its button sends, or its card dropped on the board (`12b`), for a member of
 * the board; whether the task takes it from them is the store's to say. A form the membership could
 * not be checked for is offered again.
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
      let place = readDropPlace(form)
      if (place === null) return new Response('Bad Request', { status: 400 })
      let request = requestOf(MOVES[name], sentVersion(form, context.url), place)
      return makeMove(context, visit, dependencies, request)
    },
  })
}
