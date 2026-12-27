import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { BoardStore } from '../data/boards.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { doneShownSince } from '../domain/done-period.ts'
import { knownSolvers, readSolverFilter } from '../domain/solver-filter.ts'
import { now, pragueDay } from '../domain/time.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { BoardPage } from './board-page.tsx'
import { visitBoard } from './board-visit.tsx'

/** `/boards/{key}`: the board, for its group and for an administrator. */
export function createShowBoardAction({ boards, tasks }: { boards: BoardStore; tasks: TaskStore }) {
  return createAction(routes.board, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response
      let today = pragueDay(now())
      let shown = await tasks.listOnBoard(visit.board.id, doneShownSince(today))
      let asked = readSolverFilter(context.url.searchParams, person.id)
      /* Whoever the address names is asked for only then, and only among this board's people. */
      let known = typeof asked === 'string' ? [] : await tasks.peopleOfBoard(visit.board.id)
      let viewer = { id: person.id, name: person.displayName }
      return context.render(
        <BoardPage
          board={visit.board}
          boards={visit.boards}
          filter={knownSolvers(asked, [
            ...known,
            viewer,
            ...shown.flatMap(({ solvers }) => solvers),
          ])}
          known={known}
          person={person}
          standing={visit.standing}
          tasks={shown}
          today={today}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
