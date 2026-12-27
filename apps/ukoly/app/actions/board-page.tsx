import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { Board as BoardColumns } from '@vednemesicnik/ui/public/board/component.tsx'
import { BoardColumn } from '@vednemesicnik/ui/public/board-column/component.tsx'
import { BoardColumnHead } from '@vednemesicnik/ui/public/board-column-head/component.tsx'
import { BoardColumnTitle } from '@vednemesicnik/ui/public/board-column-title/component.tsx'
import { BoardEmpty } from '@vednemesicnik/ui/public/board-empty/component.tsx'
import { BoardList } from '@vednemesicnik/ui/public/board-list/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { BoardTask } from '../data/board-tasks.server.ts'
import type { Board } from '../data/boards.server.ts'
import { inColumns } from '../domain/board-columns.ts'
import { fromBoardSearch } from '../domain/board-return.ts'
import type { BoardStanding } from '../domain/membership.ts'
import { filterTasks, type SolverFilter, type SolverPerson } from '../domain/solver-filter.ts'
import { STATE_NAMES } from '../domain/task-state.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { BoardCard } from './board-card.tsx'
import { BoardFilter } from './board-filter.tsx'
import { emptyBoard, emptyColumn, notInBoardGroupNote } from './board-page-words.ts'
import { Document } from './document.tsx'
import { ReadOnlyNote } from './read-only-note.tsx'

export type BoardPageProps = {
  board: Board
  /** The person's own boards, for the panel; an administrator may read another. */
  boards: readonly Board[]
  /** What a card's step asks, over the board (`14a`). */
  dialog?: RemixNode
  /** Whose tasks the board shows (`11c`). */
  filter: SolverFilter
  /** Whom the board names beside its solvers, when the address chooses somebody. */
  known: readonly SolverPerson[]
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

/** A board's page (`11a`): its tasks in columns by their state, or why it shows none (`11d`, `11h`). */
export function BoardPage(handle: Handle<BoardPageProps>) {
  return () => {
    let { board, boards, dialog, filter, known, person, standing, tasks, toast, today } =
      handle.props
    let canAct = board.closedAt === null && standing === 'member'
    let empty = emptyBoard(board, canAct)
    let stepSearch = canAct ? fromBoardSearch(filter, person.id) : null
    return (
      <Document title={board.name}>
        <Layout
          activePath={routes.board.href({ key: board.key })}
          boards={boards}
          isInert={dialog !== undefined}
          isWide
          person={person}
          title={board.name}
          toast={toast}
        >
          <ListHeader>
            <PageTitle>{board.name}</PageTitle>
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
                {inColumns(filterTasks(tasks, filter)).map((column) => (
                  <BoardColumn key={column.state}>
                    <BoardColumnHead>
                      <BoardColumnTitle>
                        {STATE_NAMES[column.state]}
                        <HeadingCount>{column.tasks.length}</HeadingCount>
                      </BoardColumnTitle>
                    </BoardColumnHead>
                    {column.tasks.length === 0 ? (
                      <BoardEmpty>{emptyColumn(column.state, filter, person.id)}</BoardEmpty>
                    ) : (
                      <BoardList>
                        {column.tasks.map((task) => (
                          <li key={task.id}>
                            <BoardCard
                              board={board}
                              filter={filter}
                              personId={person.id}
                              stepSearch={stepSearch}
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
            </>
          )}
        </Layout>
        {dialog}
      </Document>
    )
  }
}
