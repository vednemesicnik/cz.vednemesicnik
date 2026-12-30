import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { DetailHeaderActions } from '@vednemesicnik/ui/public/detail-header-actions/component.tsx'
import { DetailLayout } from '@vednemesicnik/ui/public/detail-layout/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { Task } from '../../data/tasks.server.ts'
import { type BoardStanding, canActOn } from '../../domain/membership.ts'
import { removableSolvers } from '../../domain/solver-removal.ts'
import { canMove } from '../../domain/task-moves.ts'
import { STATE_NAMES } from '../../domain/task-state.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { ReadOnlyNote } from '../read-only-note.tsx'
import { ChangedMeanwhile } from './changed-meanwhile.tsx'
import { NOT_DELETED, NOT_DELETED_CHANGED } from './deletion-words.ts'
import { TaskActions } from './task-actions.tsx'
import { TaskFacts } from './task-facts.tsx'
import { type TaskQuestion, TaskQuestionDialog } from './task-question.tsx'
import { TaskTexts } from './task-texts.tsx'
import {
  closedMeanwhile,
  NOT_CHANGED,
  NOT_EDITED,
  notInGroupNote,
  STATE_TONES,
  stateDetail,
} from './task-words.ts'

export type TaskRefusal = {
  /** The change was the task's deletion, so the page says that the task stayed. */
  isDeletion?: boolean
  unsaved?: RemixNode
}

export type TaskPageProps = {
  board: Board
  /** The person's own boards, for the panel. */
  boards: readonly Board[]
  /** The page's own address, where the answer to a refused form draws it at another. */
  pageHref?: string
  person: SignedInPerson
  /** The dialog over the page. */
  question?: TaskQuestion
  /**
   * A change of the task that was refused, because somebody was first or the board was closed
   * (`13g`), and what the person wrote with it, for them to copy.
   */
  refusal?: TaskRefusal
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
  task: Task
  toast?: PageToast
}

/** `.pg960` of `navrh.css`. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  minWidth: 0,
  [PHONE]: { gap: '16px' },
})

/**
 * The page of one task (`13a`–`13f`): its texts and its history beside its facts, which a phone
 * shows first.
 */
export function TaskPage(handle: Handle<TaskPageProps>) {
  return () => {
    let { board, boards, pageHref, person, question, refusal, standing, task, toast } = handle.props
    let boardHref = routes.board.href({ key: board.key })
    let address = { key: board.key, number: String(task.number) }
    let at = now()
    let canAct = canActOn(board, standing)
    let isSolver = task.solvers.some(({ id }) => id === person.id)
    let { full, short } = stateDetail(task, at)
    let tag = { children: STATE_NAMES[task.state], tone: STATE_TONES[task.state] }

    return (
      <Document title={task.title}>
        <Layout
          activePath={boardHref}
          boards={boards}
          isInert={question !== undefined}
          pageHref={pageHref}
          person={person}
          title={board.name}
          toast={toast}
        >
          <div mix={columnStyle}>
            <ParentLink href={boardHref}>{board.name}</ParentLink>
            {refusal !== undefined && board.closedAt !== null ? (
              <div autofocus tabIndex={-1}>
                <Callout tone="warning">
                  {closedMeanwhile(
                    board.closedAt,
                    at,
                    refusal.isDeletion ? NOT_DELETED : NOT_EDITED,
                  )}
                  {refusal.unsaved}
                </Callout>
              </div>
            ) : (
              <ReadOnlyNote
                board={board}
                notInGroup={notInGroupNote(board.groupEmail)}
                standing={standing}
              />
            )}
            {refusal !== undefined && board.closedAt === null ? (
              <ChangedMeanwhile
                outcome={refusal.isDeletion ? NOT_DELETED_CHANGED : NOT_CHANGED}
                task={task}
                unsaved={refusal.unsaved}
              />
            ) : null}
            <DetailHeader>
              <DetailHeaderAbout>
                <PageTitle>{task.title}</PageTitle>
                <ByWidth
                  narrow={<StatusTag {...tag} detail={short} />}
                  wide={<StatusTag {...tag} detail={full} />}
                />
              </DetailHeaderAbout>
              {canAct ? (
                <TaskActions
                  boardKey={board.key}
                  canDelete={person.isAdmin}
                  personId={person.id}
                  task={task}
                />
              ) : person.isAdmin && board.closedAt === null ? (
                /* `13e`: all an administrator can do on a board whose group they are not in. */
                <DetailHeaderActions>
                  <ButtonLink
                    data-rmx-document
                    href={routes.tasks.askDelete.href(address)}
                    tone="danger"
                    variant="ghost"
                  >
                    Smazat úkol…
                  </ButtonLink>
                </DetailHeaderActions>
              ) : null}
            </DetailHeader>
            <DetailLayout>
              <TaskFacts
                at={at}
                boardName={board.name}
                letGoHref={
                  canAct && canMove('let-go', task.state, isSolver)
                    ? routes.tasks.letGo.href(address)
                    : null
                }
                personId={person.id}
                removeHref={
                  canAct &&
                  canMove('remove-solvers', task.state, isSolver) &&
                  removableSolvers(task.solvers, person.id).length > 0
                    ? routes.tasks.askRemoveSolvers.href(address)
                    : null
                }
                task={task}
              />
              <TaskTexts task={task} />
            </DetailLayout>
          </div>
        </Layout>
        {question === undefined ? null : (
          <TaskQuestionDialog
            boardKey={board.key}
            groupEmail={board.groupEmail}
            personId={person.id}
            question={question}
            task={task}
          />
        )}
      </Document>
    )
  }
}
