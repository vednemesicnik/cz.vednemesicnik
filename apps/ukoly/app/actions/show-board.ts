import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { BoardStore } from '../data/boards.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { readSolverFilter } from '../domain/solver-filter.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { visitBoard } from './board-visit.tsx'
import { renderBoard } from './render-board.tsx'

/** `/boards/{key}`: the board, for its group and for an administrator. */
export function createShowBoardAction({ boards, tasks }: { boards: BoardStore; tasks: TaskStore }) {
  return createAction(routes.board, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response
      return renderBoard(context, tasks, {
        asked: readSolverFilter(context.url.searchParams, person.id),
        person,
        toast: takeToast(context),
        visit,
      })
    },
  })
}
