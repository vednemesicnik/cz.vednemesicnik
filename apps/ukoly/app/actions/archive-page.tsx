import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Pagination } from '@vednemesicnik/ui/public/pagination/component.tsx'
import { RecordList } from '@vednemesicnik/ui/public/record-list/component.tsx'
import { RecordRow } from '@vednemesicnik/ui/public/record-row/component.tsx'
import { RecordRowMeta } from '@vednemesicnik/ui/public/record-row-meta/component.tsx'
import { RecordRowNote } from '@vednemesicnik/ui/public/record-row-note/component.tsx'
import { RecordRowTag } from '@vednemesicnik/ui/public/record-row-tag/component.tsx'
import { RecordRowTitle } from '@vednemesicnik/ui/public/record-row-title/component.tsx'
import { SEARCH_WHILE_TYPING_MARK } from '@vednemesicnik/ui/public/search-form.ts'
import { SearchField } from '@vednemesicnik/ui/public/search-field/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { UnlinkedRecordRow } from '@vednemesicnik/ui/public/unlinked-record-row/component.tsx'

import type { ArchivedTask, ArchivePart, DeletedTask } from '../data/archived-tasks.server.ts'
import type { Board } from '../data/boards.server.ts'
import type { BoardStanding } from '../domain/membership.ts'
import { STATE_NAMES } from '../domain/task-state.ts'
import { calendarDate } from '../domain/time.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { archiveHref, SEARCH_PARAMETER } from './archive-address.ts'
import {
  archivedTaskFacts,
  archivedTaskNote,
  archiveTitle,
  DELETED,
  deletedTaskFacts,
  deletedTaskTitle,
  emptyArchive,
  emptySearch,
  foundText,
  SEARCH_LABEL,
  SEARCH_PLACEHOLDER,
  WHOLE_ARCHIVE,
} from './archive-words.ts'
import { BoardHeader } from './board-header.tsx'
import { Document } from './document.tsx'
import { STATE_TONES } from './tasks/task-words.ts'

export type ArchivePageProps = {
  board: Board
  /** The person's own boards, for the panel; an administrator may read another. */
  boards: readonly Board[]
  part: ArchivePart
  person: SignedInPerson
  /** What is looked for in the titles; empty for the whole archive. */
  query: string
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
}

const searchStyle = css({ maxWidth: '480px' })

/* What was searched for may be an address, which has no place to break. */
const typedTextStyle = css({ overflowWrap: 'anywhere' })

function ArchivedRow(handle: Handle<{ boardKey: string; task: ArchivedTask }>) {
  return () => {
    let { boardKey, task } = handle.props
    let note = archivedTaskNote(task)
    return (
      <RecordRow href={routes.tasks.show.href({ key: boardKey, number: String(task.number) })}>
        <RecordRowTitle>{task.title}</RecordRowTitle>
        <RecordRowMeta>
          {archivedTaskFacts(task)}
          {note === null ? null : <RecordRowNote>{note}</RecordRowNote>}
        </RecordRowMeta>
        <RecordRowTag>
          <StatusTag detail={calendarDate(task.at)} tone={STATE_TONES[task.state]}>
            {STATE_NAMES[task.state]}
          </StatusTag>
        </RecordRowTag>
      </RecordRow>
    )
  }
}

/** What is left of a deleted task, its reason whole, since it is nowhere else (`17a`). */
function DeletedRow(handle: Handle<{ task: DeletedTask }>) {
  return () => {
    let { task } = handle.props
    return (
      <UnlinkedRecordRow>
        <RecordRowTitle>{deletedTaskTitle(task)}</RecordRowTitle>
        <RecordRowMeta>
          {deletedTaskFacts(task)}
          <RecordRowNote>{task.text}</RecordRowNote>
        </RecordRowMeta>
        <RecordRowTag>
          <StatusTag detail={calendarDate(task.at)} tone="neutral">
            {DELETED}
          </StatusTag>
        </RecordRowTag>
      </UnlinkedRecordRow>
    )
  }
}

/**
 * A board's archive (`17a`): the tasks that are over, the newest first, each leading to its page,
 * and between them what is left of the deleted ones, so that a missing number is explained. An
 * empty one offers no search, whatever its address asks for (`17d`).
 */
export function ArchivePage(handle: Handle<ArchivePageProps>) {
  return () => {
    let { board, boards, part, person, query, standing } = handle.props
    let title = archiveTitle(board.name)
    let empty = part.hasTasks ? emptySearch(query, part) : emptyArchive(board, part)
    return (
      <Document title={title}>
        <Layout
          activePath={routes.board.href({ key: board.key })}
          boards={boards}
          person={person}
          title={board.name}
        >
          <BoardHeader board={board} shows="archive" standing={standing} />
          {part.hasTasks ? (
            <form
              action={archiveHref(board.key)}
              method="get"
              mix={searchStyle}
              {...SEARCH_WHILE_TYPING_MARK}
            >
              <SearchField
                label={SEARCH_LABEL}
                name={SEARCH_PARAMETER}
                placeholder={SEARCH_PLACEHOLDER}
                query={query}
                resultText={foundText(part.found)}
              />
            </form>
          ) : null}
          {part.found === 0 ? (
            <EmptyState>
              <EmptyStateTitle>
                <span mix={typedTextStyle}>{empty.title}</span>
              </EmptyStateTitle>
              {empty.text === null ? null : <EmptyStateText>{empty.text}</EmptyStateText>}
              {part.hasTasks ? (
                <ButtonLink href={archiveHref(board.key)} size="sm" variant="outline">
                  {WHOLE_ARCHIVE}
                </ButtonLink>
              ) : null}
            </EmptyState>
          ) : (
            <>
              <RecordList aria-label={title}>
                {part.rows.map((row) =>
                  row.state === 'deleted' ? (
                    <DeletedRow key={row.number} task={row} />
                  ) : (
                    <ArchivedRow boardKey={board.key} key={row.number} task={row} />
                  ),
                )}
              </RecordList>
              <Pagination
                current={part.page}
                hrefOf={(page) => archiveHref(board.key, { page, query })}
                pages={part.pages}
                size="sm"
              />
            </>
          )}
        </Layout>
      </Document>
    )
  }
}
