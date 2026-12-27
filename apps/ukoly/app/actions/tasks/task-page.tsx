import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailLayout } from '@vednemesicnik/ui/public/detail-layout/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { Task } from '../../data/tasks.server.ts'
import type { BoardStanding } from '../../domain/membership.ts'
import type { TaskInput } from '../../domain/public/task-form.ts'
import { STATE_NAMES } from '../../domain/task-state.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { ReadOnlyNote } from '../read-only-note.tsx'
import { ChangedMeanwhile } from './changed-meanwhile.tsx'
import { TaskFacts } from './task-facts.tsx'
import { TaskTexts } from './task-texts.tsx'
import { NOT_CHANGED, notInGroupNote, STATE_TONES, stateDetail } from './task-words.ts'
import { narrowStyle, wideStyle } from './width-style.ts'

export type TaskPageProps = {
  board: Board
  /** The person's own boards, for the panel. */
  boards: readonly Board[]
  person: SignedInPerson
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
  task: Task
  toast?: PageToast
  /** An edit refused because the task takes none any more, for the person to copy (`13g`). */
  unsaved?: TaskInput
}

/** `.pg960` of `navrh.css`. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  minWidth: 0,
  [PHONE]: { gap: '16px' },
})

/* `.thead`: the state under a long title, and on a phone always there (`13f`). */
const headStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
  [PHONE]: { flexDirection: 'column' },
})

const titleStyle = css({ flex: '1 1 320px', minWidth: 0, [PHONE]: { flex: 'none' } })

/* `.acts`. */
const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

/**
 * The page of one task (`13a`–`13f`): its texts and its history beside its facts, which a phone
 * shows first.
 */
export function TaskPage(handle: Handle<TaskPageProps>) {
  return () => {
    let { board, boards, person, standing, task, toast, unsaved } = handle.props
    let boardHref = routes.board.href({ key: board.key })
    let at = now()
    let canEdit = board.closedAt === null && standing === 'member' && task.state !== 'cancelled'
    let { full, short } = stateDetail(task, at)
    let tag = { children: STATE_NAMES[task.state], tone: STATE_TONES[task.state] }

    return (
      <Document title={task.title}>
        <Layout
          activePath={boardHref}
          boards={boards}
          person={person}
          title={board.name}
          toast={toast}
        >
          <div mix={columnStyle}>
            <ParentLink href={boardHref}>{board.name}</ParentLink>
            <ReadOnlyNote
              board={board}
              notInGroup={notInGroupNote(board.groupEmail)}
              standing={standing}
            />
            {unsaved === undefined ? null : (
              <ChangedMeanwhile outcome={NOT_CHANGED} task={task} unsaved={unsaved} />
            )}
            <div mix={headStyle}>
              <PageTitle mix={titleStyle}>{task.title}</PageTitle>
              <span mix={wideStyle}>
                <StatusTag {...tag} detail={full} />
              </span>
              <span mix={narrowStyle}>
                <StatusTag {...tag} detail={short} isInline />
              </span>
            </div>
            {canEdit ? (
              <div mix={actionsStyle}>
                <ButtonLink
                  href={routes.tasks.edit.href({ key: board.key, number: String(task.number) })}
                  variant="outline"
                >
                  Upravit
                </ButtonLink>
              </div>
            ) : null}
            <DetailLayout>
              <TaskFacts at={at} boardName={board.name} personId={person.id} task={task} />
              <TaskTexts task={task} />
            </DetailLayout>
          </div>
        </Layout>
      </Document>
    )
  }
}
