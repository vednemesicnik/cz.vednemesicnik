import type { RemixNode } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { TaskStore } from '../data/tasks.server.ts'
import { doneShownSince } from '../domain/done-period.ts'
import { knownSolvers, type SolverFilter } from '../domain/solver-filter.ts'
import { now, pragueDay } from '../domain/time.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import type { AppContext } from '../router.ts'
import { BoardPage } from './board-page.tsx'
import type { BoardVisit } from './board-visit.tsx'

/** A board with the tasks of the filter an address asked for, or that board under a dialog. */
export async function renderBoard(
  context: Pick<AppContext, 'render'>,
  tasks: TaskStore,
  {
    asked,
    dialog,
    person,
    status = 200,
    toast,
    visit,
  }: {
    asked: SolverFilter
    dialog?: RemixNode
    person: SignedInPerson
    status?: number
    toast?: PageToast
    visit: BoardVisit
  },
): Promise<Response> {
  let { board, boards, standing } = visit
  let today = pragueDay(now())
  let shown = await tasks.listOnBoard(board.id, doneShownSince(today))
  /* Whoever the address names is asked for only then, and only among this board's people. */
  let known = typeof asked === 'string' ? [] : await tasks.peopleOfBoard(board.id)
  let viewer = { id: person.id, name: person.displayName }
  return context.render(
    <BoardPage
      board={board}
      boards={boards}
      dialog={dialog}
      filter={knownSolvers(asked, [...known, viewer, ...shown.flatMap(({ solvers }) => solvers)])}
      known={known}
      person={person}
      standing={standing}
      tasks={shown}
      today={today}
      toast={toast}
    />,
    { status },
  )
}
