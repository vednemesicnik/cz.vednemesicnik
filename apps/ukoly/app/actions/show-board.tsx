import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { membership, retryHref } from '../auth/membership.server.ts'
import type { BoardStore } from '../data/boards.server.ts'
import { boardAccess } from '../domain/membership.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { BoardPage } from './board-page.tsx'
import { UnsureBoardPage } from './unsure-board-page.tsx'

/**
 * `/boards/{key}`: the board, for its group and for an administrator. Anybody else gets what an
 * unknown key gets: a 404 or, while some group cannot be checked, a page that says so and names no
 * board (`10c`).
 */
export function createShowBoardAction({ boards }: { boards: BoardStore }) {
  return createAction(routes.board, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let [board, groups] = await Promise.all([
        boards.findByKey(context.params.key),
        membership(context, person),
      ])
      let access = boardAccess(groups, board, person)
      if (access === 'unsure') {
        return context.render(
          <UnsureBoardPage
            boards={groups.boards}
            person={person}
            retryHref={retryHref(routes.board.href({ key: context.params.key }))}
          />,
        )
      }
      if (board === null || access === 'none') return new Response('Not Found', { status: 404 })
      return context.render(
        <BoardPage
          board={board}
          boards={groups.boards}
          person={person}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
