import type { Handle } from 'remix/component'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'

import type { ListedRequest } from '../../../data/requests.server.ts'
import { ACCOUNT_ROLE_LABELS } from '../../../domain/request-form.ts'
import { ACCOUNT_KIND, type RequestKind } from '../../../domain/request-kinds.ts'
import { LISTED_STATES } from '../../../domain/request-state.ts'
import { calendarDate } from '../../../domain/time.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { QueueHeader } from '../../../ui/queue-header/component.tsx'
import { Document } from '../../document.tsx'
import { listHref } from './list-href.ts'
import type { QueuePage } from './queue-page.ts'
import { QueuePagination } from './queue-pagination.tsx'
import { requestHref } from './queue-view.ts'
import { type ListedState, RequestStatus } from './request-status.tsx'

export type ListPageProps = {
  counts: Record<ListedState, number>
  frame: AdminFrame
  kind: RequestKind
  /** Where the notice of a new request of this kind goes, or `null` when none is sent. */
  noticeTo: string | null
  /** Žádosti's own address, which the link to the form is built from. */
  origin: string
  queue: QueuePage<ListedRequest>
}

const FILTER_LABELS: Record<ListedState, string> = {
  declined: 'Zamítnuto',
  done: 'Založeno',
  waiting: 'Čeká',
}

/* The drawing's tracks (`20b`): the applicant takes what is left, and on a narrow screen keeps
   enough for a name and an address while the table scrolls sideways. A queue without the
   account's role has no column for it. */
const COLUMNS = 'minmax(200px, 1fr) 150px 130px 110px'
const COLUMNS_WITHOUT_ROLE = 'minmax(200px, 1fr) 130px 110px'

/** What an empty filter says (`20b`): where the next notice goes, or how a request gets there. */
function Empty(handle: Handle<{ noticeTo: string | null; state: ListedState }>) {
  return () => {
    let { noticeTo, state } = handle.props
    switch (state) {
      case 'waiting':
        return (
          <EmptyState>
            <EmptyStateTitle>{tied`Žádná žádost nečeká`}</EmptyStateTitle>
            <EmptyStateText>
              {noticeTo === null
                ? tied`Žádost se tu objeví po ověření kontaktního e-mailu kódem.`
                : tied`Žádost se tu objeví po ověření kontaktního e-mailu kódem. Upozornění na nové žádosti se posílají na ${noticeTo}.`}
            </EmptyStateText>
          </EmptyState>
        )
      case 'done':
        return (
          <EmptyState>
            <EmptyStateTitle>{tied`Žádná žádost ve stavu Založeno`}</EmptyStateTitle>
            <EmptyStateText>
              {tied`Žádost se sem přesune, až ji označíte jako založenou. Zůstane tu 6 měsíců od rozhodnutí.`}
            </EmptyStateText>
          </EmptyState>
        )
      case 'declined':
        return (
          <EmptyState>
            <EmptyStateTitle>{tied`Žádná zamítnutá žádost`}</EmptyStateTitle>
            <EmptyStateText>
              {tied`Žádost se sem přesune, až ji zamítnete. Zůstane tu 6 měsíců od rozhodnutí.`}
            </EmptyStateText>
          </EmptyState>
        )
    }
  }
}

/**
 * `20b`: one kind's verified requests of one state, the one waiting longest first, so whoever
 * waits longest is next, or the newest decision. An unverified request never appears.
 */
export function ListPage(handle: Handle<ListPageProps>) {
  return () => {
    let { counts, frame, kind, noticeTo, origin, queue } = handle.props
    let { focusedId, shown, view } = queue
    let { state } = view
    let hasRole = kind.id === ACCOUNT_KIND.id
    let columns = hasRole ? COLUMNS : COLUMNS_WITHOUT_ROLE

    return (
      <Document title={kind.queueLabel}>
        <Layout active={{ queue: kind.id }} frame={frame} title={kind.queueLabel}>
          <QueueHeader kind={kind} origin={origin} />
          {frame.isUnsure ? <MembershipUnsure about="queues" retryHref={frame.retryHref} /> : null}
          {/* In a plain block: straight in the page's column it would stretch across it. */}
          <div>
            <StateFilter
              items={LISTED_STATES.map((item) => ({
                count: counts[item],
                href: listHref({ kind: kind.id, state: item }),
                isActive: item === state,
                isWaiting: item === 'waiting',
                label: FILTER_LABELS[item],
              }))}
              label="Stav"
            />
          </div>
          {shown.length === 0 ? (
            <Empty noticeTo={noticeTo} state={state} />
          ) : (
            <Table label={kind.queueLabel}>
              <TableRow columns={columns} isHead>
                <span role="columnheader">Žadatel</span>
                {hasRole ? <span role="columnheader">Účet chce jako</span> : null}
                <span role="columnheader">Podáno</span>
                <span role="columnheader">Stav</span>
              </TableRow>
              {shown.map((request, index) => (
                <TableRow columns={columns} isLast={index === shown.length - 1} key={request.id}>
                  <TableRowTitle
                    href={requestHref({ id: request.id, view })}
                    isFocused={request.id === focusedId}
                    sub={request.contactEmail}
                    title={`${request.firstName} ${request.lastName}`}
                  />
                  {hasRole ? (
                    <span role="cell">
                      {request.role === null ? '' : ACCOUNT_ROLE_LABELS[request.role]}
                    </span>
                  ) : null}
                  <span role="cell">{calendarDate(request.verifiedAt)}</span>
                  <span role="cell">
                    <RequestStatus state={state} />
                  </span>
                </TableRow>
              ))}
            </Table>
          )}
          <QueuePagination kind={kind.id} queue={queue} />
        </Layout>
      </Document>
    )
  }
}
