import type { RemixNode } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'

import type { TaskStore } from '../data/tasks.server.ts'
import { hasOrderMode, type OrderedColumn } from '../domain/column-order.ts'
import { doneShownSince } from '../domain/done-period.ts'
import { knownSolvers, type SolverFilter } from '../domain/solver-filter.ts'
import { now, pragueDay } from '../domain/time.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import type { AppContext } from '../router.ts'
import { BoardPage } from './board-page.tsx'
import type { BoardVisit } from './board-visit.tsx'
import { OrderPage } from './order-page.tsx'

/**
 * A board with the tasks of the filter an address asked for, or that board under a dialog. The order
 * mode the address asked for stands in its place for a member of an open board, over a whole column
 * with something to order (`12a`); anybody else sees the board.
 */
export async function renderBoard(
  context: Pick<AppContext, 'render'>,
  tasks: TaskStore,
  {
    asked,
    dialog,
    movedTaskId = null,
    ordering,
    person,
    status = 200,
    toast,
    visit,
  }: {
    asked: SolverFilter
    dialog?: RemixNode
    movedTaskId?: string | null
    /** The column to order, with the move that brought the page here. */
    ordering?: { column: OrderedColumn; move: OrderMove | null }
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
  let filter = knownSolvers(asked, [...known, viewer, ...shown.flatMap(({ solvers }) => solvers)])
  if (ordering !== undefined) {
    let column = shown.filter(({ state }) => state === ordering.column)
    if (hasOrderMode({ board, filter, standing }, column.length)) {
      return context.render(
        <OrderPage
          {...ordering}
          board={board}
          boards={boards}
          person={person}
          tasks={column}
          toast={toast}
          today={today}
        />,
        { status },
      )
    }
  }
  return context.render(
    <BoardPage
      board={board}
      boards={boards}
      dialog={dialog}
      filter={filter}
      isAfterMove={ordering !== undefined && ordering.move !== null}
      known={known}
      movedTaskId={movedTaskId}
      person={person}
      standing={standing}
      tasks={shown}
      today={today}
      toast={toast}
    />,
    { status },
  )
}
