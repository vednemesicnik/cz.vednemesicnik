import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { OrderingItems } from '@vednemesicnik/ui/ordering-items/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { isMovedItemGone, type OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'
import { orderingTitle } from '@vednemesicnik/ui/public/order-words.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { Board } from '../data/boards.server.ts'
import type { BoardTask } from '../data/task-rows.server.ts'
import { type OrderedColumn, orderSearch } from '../domain/column-order.ts'
import { STATE_NAMES } from '../domain/task-state.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { columnAnchor } from './column-anchor.ts'
import { ORDER_BY_MOUSE, ORDER_LEAD, ORDER_OVER_LABEL, solversText } from './board-page-words.ts'
import { Document } from './document.tsx'
import { TaskDay } from './task-day.tsx'
import { taskAnchor } from './tasks/task-anchor.ts'

export type OrderPageProps = {
  board: Board
  /** The person's own boards, for the panel. */
  boards: readonly Board[]
  column: OrderedColumn
  /** The move that brought the page here, for this one load. */
  move: OrderMove | null
  person: SignedInPerson
  /** The tasks of the column in their order, two at least. */
  tasks: readonly BoardTask[]
  today: Temporal.PlainDate
  toast?: PageToast
}

/* As wide as text is read, so the buttons stand near the name they move. */
const orderingStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxInlineSize: 'var(--detail-main-width)',
  width: '100%',
})

const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  margin: 0,
})

const byMouseStyle = css({
  '@media (scripting: enabled) and (hover: hover) and (pointer: fine)': { display: 'inline' },
  display: 'none',
})

/** What an order is decided by, and what tells two tasks of one name apart: `#17 · do 15. 12. · Vy`. */
function detailOf(task: BoardTask, personId: string, today: Temporal.PlainDate): RemixNode {
  return (
    <>
      {`#${task.number}`}
      {task.dueOn === null ? null : (
        <>
          {' · '}
          <TaskDay task={task} today={today} />
        </>
      )}
      {task.solvers.length === 0 ? null : ` · ${solversText(task.solvers, 'all', personId)}`}
    </>
  )
}

/**
 * The order mode of one column (`12a`, `12c`): its tasks alone, each moved by its buttons or its
 * grip and saved at once. A task moves to another column on the board and on its own page.
 */
export function OrderPage(handle: Handle<OrderPageProps>) {
  return () => {
    let { board, boards, column, move, person, tasks, toast, today } = handle.props
    let boardHref = routes.board.href({ key: board.key })
    let name = STATE_NAMES[column]
    return (
      <Document title={`${orderingTitle(name)} · ${board.name}`}>
        <Layout
          activePath={boardHref}
          boards={boards}
          person={person}
          title={board.name}
          toast={toast}
        >
          <div mix={orderingStyle}>
            <ListHeader>
              <PageTitle>{orderingTitle(name)}</PageTitle>
              <ListHeaderAction>
                <ButtonLink
                  autofocus={isMovedItemGone(move, tasks) ? true : undefined}
                  href={`${boardHref}#${columnAnchor(column)}`}
                  variant="outline"
                >
                  {ORDER_OVER_LABEL}
                </ButtonLink>
              </ListHeaderAction>
            </ListHeader>
            <p mix={leadStyle}>
              {ORDER_LEAD}
              <span mix={byMouseStyle}> {ORDER_BY_MOUSE}</span>
            </p>
            <OrderingItems
              hasMoveToStart
              id="column-order"
              items={tasks.map((task) => ({
                action:
                  routes.tasks.order.href({ key: board.key, number: String(task.number) }) +
                  orderSearch(column),
                anchor: taskAnchor(task.number),
                detail: detailOf(task, person.id, today),
                id: task.id,
                name: task.title,
              }))}
              label={name}
              move={move}
            />
          </div>
        </Layout>
      </Document>
    )
  }
}
