import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { RecordList } from '@vednemesicnik/ui/public/record-list/component.tsx'
import { RecordRow } from '@vednemesicnik/ui/public/record-row/component.tsx'
import { RecordRowLate } from '@vednemesicnik/ui/public/record-row-late/component.tsx'
import { RecordRowMeta } from '@vednemesicnik/ui/public/record-row-meta/component.tsx'
import { RecordRowTitle } from '@vednemesicnik/ui/public/record-row-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { WaitingCount } from '@vednemesicnik/ui/public/waiting-count/component.tsx'

import { retryHref } from '../auth/membership.server.ts'
import type { BoardCounts } from '../data/board-counts.server.ts'
import type { Board } from '../data/boards.server.ts'
import type { Membership } from '../domain/membership.ts'
import type { MyTask } from '../domain/my-tasks.ts'
import { calendarDate, pragueDay } from '../domain/time.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { MembershipUnsure } from '../ui/membership-unsure/component.tsx'
import { NoBoard } from '../ui/no-board/component.tsx'
import { Document } from './document.tsx'
import { deadlineFact } from './my-task-words.ts'
import { backlogText, freeText, readyText, startedText } from './overview-words.ts'
import { linkTouchStyle } from './tasks/touch-style.ts'

export type OverviewPageProps = {
  /** The moment the page is drawn for: what is late. */
  at: Temporal.Instant
  /** What waits on each open board, by its `id`. */
  counts: ReadonlyMap<string, BoardCounts>
  /** Without the `@`. */
  domain: string
  membership: Membership
  person: SignedInPerson
  /** The person's tasks, in their order (`inMyOrder()`). */
  tasks: readonly MyTask[]
  toast?: PageToast
}

const STARTED_TITLE_ID = 'started-title'
const BOARDS_TITLE_ID = 'boards-title'

const myTasksLinkStyle = css({ alignSelf: 'flex-start', fontSize: '14px' })

const arrowStyle = css({ display: 'inline-block', marginLeft: '0.25em' })

function MyTasksLink(handle: Handle<{ children: string }>) {
  return () => (
    <Link href={routes.my.href()} mix={[myTasksLinkStyle, linkTouchStyle]}>
      {/* One child, since on a phone the link is a flex box and would underline the arrow. */}
      <span>
        {handle.props.children}
        <span aria-hidden="true" mix={arrowStyle}>
          →
        </span>
      </span>
    </Link>
  )
}

/** One task the person works on (`10f`): by when, on which board and under which number. */
function StartedRow(handle: Handle<{ task: MyTask; today: Temporal.PlainDate }>) {
  return () => {
    let { task, today } = handle.props
    let { board, number, title } = task
    let { full, isLate, short } = deadlineFact(task, today)
    let deadline = <ByWidth narrow={short} wide={full} />
    return (
      <RecordRow href={routes.tasks.show.href({ key: board.key, number: String(number) })}>
        <RecordRowTitle>{title}</RecordRowTitle>
        <RecordRowMeta>
          {isLate ? <RecordRowLate>{deadline}</RecordRowLate> : deadline}
          {` · ${board.name} · #${number}`}
        </RecordRowMeta>
      </RecordRow>
    )
  }
}

/** One board: what waits on it, or since when it is closed. */
function BoardRow(handle: Handle<{ board: Board; counts: BoardCounts | undefined }>) {
  return () => {
    let { board, counts } = handle.props
    return (
      <RecordRow href={routes.board.href({ key: board.key })}>
        <RecordRowTitle>{board.name}</RecordRowTitle>
        <RecordRowMeta>
          {board.closedAt === null
            ? null
            : tied`zavřená ${calendarDate(board.closedAt)} · jen ke čtení`}
          {counts === undefined ? null : (
            <>
              {readyText(counts.ready)}
              {counts.free === 0 ? null : (
                <>
                  {tied`, z toho `}
                  <WaitingCount>{freeText(counts.free)}</WaitingCount>
                </>
              )}
              {` · ${startedText(counts.started)} · ${backlogText(counts.backlog)}`}
            </>
          )}
        </RecordRowMeta>
      </RecordRow>
    )
  }
}

/**
 * `/`, the overview (`10d`): what the person is working on, then the boards of their groups with
 * what waits there, the closed ones last. With nothing started, a link to _Moje úkoly_ is all that
 * stands of the first part, and only for somebody who has a task there. In no group, the sentence
 * of `10b` naming whom to write to; when a group could not be checked, the strip of `10c` over what
 * could be, which never says that the person has none.
 */
export function OverviewPage(handle: Handle<OverviewPageProps>) {
  return () => {
    let { at, counts, domain, membership, person, tasks, toast } = handle.props
    let { boards, isUnsettled } = membership
    let started = tasks.filter(({ state }) => state === 'started')
    let today = pragueDay(at)

    return (
      <Document title="Přehled">
        <Layout
          activePath={routes.home.href()}
          boards={boards}
          person={person}
          title="Přehled"
          toast={toast}
        >
          <PageTitle>Přehled</PageTitle>
          {isUnsettled ? (
            <MembershipUnsure about="overview" retryHref={retryHref(getContext().url)} />
          ) : null}
          {started.length > 0 ? (
            <DetailSection titleId={STARTED_TITLE_ID}>
              <DetailSectionTitle>
                Rozpracované
                <HeadingCount>{started.length}</HeadingCount>
              </DetailSectionTitle>
              <RecordList aria-labelledby={STARTED_TITLE_ID}>
                {started.map((task) => (
                  <StartedRow task={task} today={today} />
                ))}
              </RecordList>
              <MyTasksLink>{`Všechny moje úkoly (${tasks.length})`}</MyTasksLink>
            </DetailSection>
          ) : tasks.length > 0 ? (
            <MyTasksLink>Moje úkoly</MyTasksLink>
          ) : null}
          {boards.length === 0 ? null : (
            <DetailSection titleId={BOARDS_TITLE_ID}>
              <DetailSectionTitle>Nástěnky</DetailSectionTitle>
              <RecordList aria-labelledby={BOARDS_TITLE_ID}>
                {boards.map((board) => (
                  <BoardRow board={board} counts={counts.get(board.id)} />
                ))}
              </RecordList>
            </DetailSection>
          )}
          {boards.length === 0 && !isUnsettled ? <NoBoard domain={domain} /> : null}
        </Layout>
      </Document>
    )
  }
}
