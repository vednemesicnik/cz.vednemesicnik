import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Queue } from '@vednemesicnik/ui/public/queue/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { retryHref } from '../auth/membership.server.ts'
import type { Board } from '../data/boards.server.ts'
import { boardsOfMyTasks, type MyTask } from '../domain/my-tasks.ts'
import { NOBODYS_SEARCH } from '../domain/solver-filter.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { MembershipUnsure } from '../ui/membership-unsure/component.tsx'
import { NoBoard } from '../ui/no-board/component.tsx'
import { Document } from './document.tsx'
import { MyTaskCard } from './my-task-card.tsx'
import { linkTouchStyle } from './tasks/touch-style.ts'

export type MyTasksPageProps = {
  /** The moment the page is drawn for: what is late, and what is of today. */
  at: Temporal.Instant
  /** The boards whose group the person is in. */
  boards: readonly Board[]
  /** What a task's step asks, over the list (`14a`). */
  dialog?: RemixNode
  /** Without the `@`. */
  domain: string
  /** Whether some board's group could not be checked, so its tasks may be missing (`10c`). */
  isUnsettled: boolean
  person: SignedInPerson
  /** In their order (`inMyOrder()`). */
  tasks: readonly MyTask[]
  toast?: PageToast
}

/* `.blinks` of `16b`. */
const boardLinksStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '14px',
  gap: '4px 20px',
})

/** `16b`: nothing to do, and on which boards to look for something. */
function NoTask(handle: Handle<{ boards: readonly Board[] }>) {
  return () => {
    let open = boardsOfMyTasks(handle.props.boards)
    return (
      <EmptyState>
        <EmptyStateTitle>{tied`Nemáte žádné nehotové úkoly`}</EmptyStateTitle>
        {open.length === 0 ? null : (
          <>
            <EmptyStateText>{tied`Volné úkoly hledejte ve sloupci K řešení.`}</EmptyStateText>
            <div mix={boardLinksStyle}>
              {open.map(({ key, name }) => (
                <Link href={routes.board.href({ key }) + NOBODYS_SEARCH} mix={linkTouchStyle}>
                  {name}
                </Link>
              ))}
            </div>
          </>
        )}
      </EmptyState>
    )
  }
}

/**
 * _Moje úkoly_ (`16a`): what the person solves on all their boards, each with its next step. While
 * a group cannot be checked, the strip of `10c` stands over what could be, and the page never says
 * that the person has none.
 */
export function MyTasksPage(handle: Handle<MyTasksPageProps>) {
  return () => {
    let { at, boards, dialog, domain, isUnsettled, person, tasks, toast } = handle.props
    return (
      <Document title="Moje úkoly">
        <Layout
          activePath={routes.my.href()}
          boards={boards}
          isInert={dialog !== undefined}
          person={person}
          title="Moje úkoly"
          toast={toast}
        >
          <PageTitle>Moje úkoly</PageTitle>
          {isUnsettled ? (
            <MembershipUnsure about="my-tasks" retryHref={retryHref(getContext().url)} />
          ) : null}
          {tasks.length > 0 ? (
            <Queue>
              {tasks.map((task) => (
                <MyTaskCard at={at} personId={person.id} task={task} />
              ))}
            </Queue>
          ) : isUnsettled ? null : boards.length === 0 ? (
            <NoBoard domain={domain} />
          ) : (
            <NoTask boards={boards} />
          )}
        </Layout>
        {dialog}
      </Document>
    )
  }
}
