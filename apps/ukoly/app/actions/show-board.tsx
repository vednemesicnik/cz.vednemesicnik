import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { BoardStore } from '../data/boards.server.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { BoardPage } from './board-page.tsx'
import { visitBoard } from './board-visit.tsx'

/** `/boards/{key}`: the board, for its group and for an administrator. */
export function createShowBoardAction({ boards }: { boards: BoardStore }) {
  return createAction(routes.board, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response
      return context.render(
        <BoardPage
          board={visit.board}
          boards={visit.boards}
          canAdd={visit.standing === 'member' && visit.board.closedAt === null}
          person={person}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
