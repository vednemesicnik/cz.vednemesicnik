import { createAction } from 'remix/router'
import { takeMove } from '@vednemesicnik/server-kit/order.server.ts'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { BoardStore } from '../data/boards.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { askedOrder } from '../domain/column-order.ts'
import { readSolverFilter } from '../domain/solver-filter.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { visitBoard } from './board-visit.tsx'
import { takeMovedTask } from './moved-task.server.ts'
import { renderBoard } from './render-board.tsx'

/**
 * `/boards/{key}`: the board, for its group and for an administrator, or with `?order=` the order mode
 * of one of its columns.
 */
export function createShowBoardAction({ boards, tasks }: { boards: BoardStore; tasks: TaskStore }) {
  return createAction(routes.board, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response
      let column = askedOrder(context.url.searchParams)
      return renderBoard(context, tasks, {
        asked: readSolverFilter(context.url.searchParams, person.id),
        movedTaskId: takeMovedTask(context),
        ordering: column === null ? undefined : { column, move: takeMove(context) },
        person,
        toast: takeToast(context),
        visit,
      })
    },
  })
}
