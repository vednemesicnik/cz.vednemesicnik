import type { BoardTask } from '../data/task-rows.server.ts'
import { COLUMN_STATES, type ColumnState } from '../domain/board-columns.ts'
import { isOrderedColumn, orderSearch } from '../domain/column-order.ts'
import { type DropMove, dropMove } from '../domain/drop-moves.ts'
import type { SolverFilter } from '../domain/solver-filter.ts'
import { stepSearch } from '../domain/step-return.ts'
import { routes } from '../routes.ts'
import type { CardDrop } from './public/board-drag/component.tsx'

/** The step a drop starts, by the name of its route; two of them ask first (`14a`, `14e`). */
const DROP_ROUTES = {
  backlog: 'backlog',
  finish: 'askFinish',
  ready: 'ready',
  reopen: 'reopen',
  start: 'start',
  stop: 'stop',
} as const satisfies Record<DropMove, keyof typeof routes.tasks>

/** Where a card dropped into a column goes when its place there is not the person's to choose. */
const LANDS = { backlog: 'first', done: 'first', ready: 'last', started: 'first' } as const

/**
 * What dropping the card of a task into each column does, for a member of an open board (`12b`); a
 * column that does not take it is left out. On a filtered board a drag only changes the column:
 * hidden cards stand between the ones shown, so the card goes where its button would put it.
 */
export function cardDrops(
  task: BoardTask,
  { boardKey, filter, personId }: { boardKey: string; filter: SolverFilter; personId: string },
): Partial<Record<ColumnState, CardDrop>> {
  let address = { key: boardKey, number: String(task.number) }
  let search = stepSearch({ filter, isDrag: true, list: 'board' }, personId)
  let isSolver = task.solvers.some(({ id }) => id === personId)
  let drops: Partial<Record<ColumnState, CardDrop>> = {}
  if (filter === 'all' && isOrderedColumn(task.state)) {
    let order = new URLSearchParams(orderSearch(task.state))
    drops[task.state] = {
      href: `${routes.tasks.order.href(address)}${search}&${order}`,
      isAsked: false,
      lands: 'at-place',
    }
  }
  for (let column of COLUMN_STATES) {
    let move = dropMove(task.state, column, isSolver)
    if (move === null) continue
    /* Going back to the backlog asks only about a task somebody has. */
    let route: keyof typeof routes.tasks =
      move === 'backlog' && task.solvers.length > 0 ? 'askBacklog' : DROP_ROUTES[move]
    drops[column] = {
      href: routes.tasks[route].href(address) + search,
      isAsked: route === 'askBacklog' || route === 'askFinish',
      lands: filter === 'all' && isOrderedColumn(column) ? 'at-place' : LANDS[column],
    }
  }
  return drops
}
