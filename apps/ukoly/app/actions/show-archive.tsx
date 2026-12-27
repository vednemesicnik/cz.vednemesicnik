import { createAction } from 'remix/router'

import type { BoardStore } from '../data/boards.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { doneShownSince } from '../domain/done-period.ts'
import { now, pragueDay } from '../domain/time.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { archiveViewOf } from './archive-address.ts'
import { ArchivePage } from './archive-page.tsx'
import { visitBoard } from './board-visit.tsx'

/** `/boards/{key}/archive`: the board's archive (`17a`), for whoever reads the board, a closed one too. */
export function createShowArchiveAction({
  boards,
  tasks,
}: {
  boards: BoardStore
  tasks: TaskStore
}) {
  return createAction(routes.archive, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response
      let view = archiveViewOf(context.url.searchParams)
      let part = await tasks.listArchived(visit.board.id, {
        ...view,
        doneSince: doneShownSince(pragueDay(now())),
      })
      return context.render(
        <ArchivePage
          board={visit.board}
          boards={visit.boards}
          part={part}
          person={person}
          query={view.query}
          standing={visit.standing}
        />,
      )
    },
  })
}
