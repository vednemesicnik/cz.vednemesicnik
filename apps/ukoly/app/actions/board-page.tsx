import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { Board as BoardColumns } from '@vednemesicnik/ui/public/board/component.tsx'
import { BoardColumn } from '@vednemesicnik/ui/public/board-column/component.tsx'
import { BoardColumnHead } from '@vednemesicnik/ui/public/board-column-head/component.tsx'
import { BoardColumnTitle } from '@vednemesicnik/ui/public/board-column-title/component.tsx'
import { BoardColumnTool } from '@vednemesicnik/ui/public/board-column-tool/component.tsx'
import { BoardEmpty } from '@vednemesicnik/ui/public/board-empty/component.tsx'
import { BoardList } from '@vednemesicnik/ui/public/board-list/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { ORDER_LABEL } from '@vednemesicnik/ui/public/order-words.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { Board } from '../data/boards.server.ts'
import type { BoardTask } from '../data/task-rows.server.ts'
import { inColumns } from '../domain/board-columns.ts'
import { hasOrderMode, isOrderedColumn, orderSearch } from '../domain/column-order.ts'
import { type BoardStanding, canActOn } from '../domain/membership.ts'
import { filterTasks, type SolverFilter, type SolverPerson } from '../domain/solver-filter.ts'
import { stepSearch } from '../domain/step-return.ts'
import { STATE_NAMES } from '../domain/task-state.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { BoardCard } from './board-card.tsx'
import { BoardFilter } from './board-filter.tsx'
import { emptyBoard, emptyColumn, notInBoardGroupNote } from './board-page-words.ts'
import { cardDrops } from './card-drops.ts'
import { columnAnchor } from './column-anchor.ts'
import { Document } from './document.tsx'
import { DragForm } from './drag-form.tsx'
import { BoardDrag, type DragCard } from './public/board-drag/component.tsx'
import { DRAG_CARD_ATTRIBUTE, DRAG_COLUMN_ATTRIBUTE } from './public/board-drag/drag-marks.ts'
import { ReadOnlyNote } from './read-only-note.tsx'

export type BoardPageProps = {
  board: Board
  /** The person's own boards, for the panel; an administrator may read another. */
  boards: readonly Board[]
  /** What a card's step asks, over the board (`14a`). */
  dialog?: RemixNode
  /** Whose tasks the board shows (`11c`). */
  filter: SolverFilter
  /** A move in the order mode led here, its column having nothing left to order; focus is on the heading. */
  isAfterMove?: boolean
  /** Whom the board names beside its solvers, when the address chooses somebody. */
  known: readonly SolverPerson[]
  /** The `id` of the task somebody just dragged here (`12d`). */
  movedTaskId: string | null
  person: SignedInPerson
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
  /** What the board shows without a filter, each column in its order. */
  tasks: readonly BoardTask[]
  today: Temporal.PlainDate
  toast?: PageToast
}

/* The board fills the window under what stands over it, and in a lower one keeps 420 px and the
   page scrolls (`11a`). */
const boardStyle = css({ flex: '1 0 420px' })

/** The cards the person may drag, by the `id` of their task. */
function dragCards(
  columns: readonly { tasks: readonly BoardTask[] }[],
  options: Parameters<typeof cardDrops>[1],
): Record<string, DragCard> {
  let tasks = columns.flatMap((column) => column.tasks)
  return Object.fromEntries(
    tasks.flatMap((task) => {
      let drops = cardDrops(task, options)
      if (Object.keys(drops).length === 0) return []
      return [[task.id, { column: task.state, drops, version: task.version }]]
    }),
  )
}

/** A board's page (`11a`): its tasks in columns by their state, or why it shows none (`11d`, `11h`). */
export function BoardPage(handle: Handle<BoardPageProps>) {
  return () => {
    let {
      board,
      boards,
      dialog,
      filter,
      isAfterMove,
      known,
      movedTaskId,
      person,
      standing,
      tasks,
      toast,
      today,
    } = handle.props
    let boardHref = routes.board.href({ key: board.key })
    let canAct = canActOn(board, standing)
    let empty = emptyBoard(board, canAct)
    let shown = inColumns(filterTasks(tasks, filter))
    let cards = canAct ? dragCards(shown, { boardKey: board.key, filter, personId: person.id }) : {}
    let search = canAct ? stepSearch({ filter, list: 'board' }, person.id) : null
    return (
      <Document title={board.name}>
        <Layout
          activePath={boardHref}
          boards={boards}
          isInert={dialog !== undefined}
          isWide
          person={person}
          title={board.name}
          toast={toast}
        >
          <ListHeader>
            <PageTitle isFocused={isAfterMove}>{board.name}</PageTitle>
            {canAct ? (
              <ListHeaderAction>
                <ButtonLink href={routes.tasks.add.href({ key: board.key })}>
                  Přidat úkol
                </ButtonLink>
              </ListHeaderAction>
            ) : null}
          </ListHeader>
          <ReadOnlyNote
            board={board}
            notInGroup={notInBoardGroupNote(board.groupEmail)}
            standing={standing}
          />
          {tasks.length === 0 ? (
            <EmptyState>
              <EmptyStateTitle>{empty.title}</EmptyStateTitle>
              {empty.text === null ? null : <EmptyStateText>{empty.text}</EmptyStateText>}
            </EmptyState>
          ) : (
            <>
              <BoardFilter
                board={board}
                filter={filter}
                known={known}
                person={person}
                tasks={tasks}
              />
              <BoardColumns mix={boardStyle}>
                {shown.map((column) => (
                  <BoardColumn
                    {...{ [DRAG_COLUMN_ATTRIBUTE]: column.state }}
                    id={columnAnchor(column.state)}
                    key={column.state}
                  >
                    <BoardColumnHead>
                      <BoardColumnTitle>
                        {STATE_NAMES[column.state]}
                        <HeadingCount>{column.tasks.length}</HeadingCount>
                      </BoardColumnTitle>
                      {isOrderedColumn(column.state) &&
                      hasOrderMode({ board, filter, standing }, column.tasks.length) ? (
                        <BoardColumnTool href={boardHref + orderSearch(column.state)}>
                          {ORDER_LABEL}
                          <span class="vdm-sr-only">{`: ${STATE_NAMES[column.state]}`}</span>
                        </BoardColumnTool>
                      ) : null}
                    </BoardColumnHead>
                    {column.tasks.length === 0 ? (
                      <BoardEmpty>{emptyColumn(column.state, filter, person.id)}</BoardEmpty>
                    ) : (
                      <BoardList>
                        {column.tasks.map((task) => (
                          <li
                            {...{ [DRAG_CARD_ATTRIBUTE]: task.id }}
                            data-rmx-key={task.id}
                            key={task.id}
                          >
                            <BoardCard
                              board={board}
                              filter={filter}
                              isChanged={task.id === movedTaskId}
                              isMovable={task.id in cards}
                              personId={person.id}
                              stepSearch={search}
                              task={task}
                              today={today}
                            />
                          </li>
                        ))}
                      </BoardList>
                    )}
                  </BoardColumn>
                ))}
              </BoardColumns>
              {canAct ? (
                <>
                  <DragForm />
                  <BoardDrag cards={cards} />
                </>
              ) : null}
            </>
          )}
        </Layout>
        {dialog}
      </Document>
    )
  }
}
