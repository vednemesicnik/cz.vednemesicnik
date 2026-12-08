import type { Handle } from 'remix/component'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderTitle } from '@vednemesicnik/ui/public/list-header-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'

import type { ListedRequest } from '../../../data/requests.server.ts'
import { REQUEST_KIND_LABELS } from '../../../domain/request-form.ts'
import { LISTED_STATES } from '../../../domain/request-state.ts'
import { calendarDate } from '../../../domain/time.ts'
import type { SignedInAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'
import { type ListedState, RequestStatus } from './request-status.tsx'

export type ListPageProps = {
  administrator: SignedInAdministrator
  /** `ADMIN_EMAIL`, where the next notice goes. */
  adminEmail: string
  counts: Record<ListedState, number>
  requests: readonly ListedRequest[]
  state: ListedState
}

const FILTER_LABELS: Record<ListedState, string> = {
  declined: 'Zamítnuto',
  done: 'Založeno',
  waiting: 'Čeká',
}

/* The drawing's tracks (`20b`): the applicant takes what is left, and on a narrow screen keeps
   enough for a name and an address while the table scrolls sideways. */
const COLUMNS = 'minmax(200px, 1fr) 150px 130px 110px'

function filterHref(state: ListedState): string {
  return state === 'waiting'
    ? routes.admin.requests.index.href()
    : `${routes.admin.requests.index.href()}?${new URLSearchParams({ state })}`
}

/** What an empty filter says (`20b`): where the next notice goes, or how a request gets there. */
function Empty(handle: Handle<{ adminEmail: string; state: ListedState }>) {
  return () => {
    let { adminEmail, state } = handle.props
    switch (state) {
      case 'waiting':
        return (
          <EmptyState>
            <EmptyStateTitle>{tied`Žádná žádost nečeká`}</EmptyStateTitle>
            <EmptyStateText>
              {tied`Žádost se tu objeví po ověření kontaktního e-mailu kódem. Upozornění na nové žádosti se posílají na ${adminEmail}.`}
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
 * `20b`: the verified requests of one state, the one waiting longest first, so whoever waits
 * longest is next. An unverified request never appears.
 */
export function ListPage(handle: Handle<ListPageProps>) {
  return () => {
    let { administrator, adminEmail, counts, requests, state } = handle.props

    return (
      <Document title="Žádosti">
        <Layout
          active="requests"
          administrator={administrator}
          title="Žádosti"
          waiting={counts.waiting}
        >
          <ListHeader>
            <ListHeaderTitle>Žádosti</ListHeaderTitle>
          </ListHeader>
          {/* In a plain block: straight in the page's column it would stretch across it. */}
          <div>
            <StateFilter
              items={LISTED_STATES.map((item) => ({
                count: counts[item],
                href: filterHref(item),
                isActive: item === state,
                isWaiting: item === 'waiting',
                label: FILTER_LABELS[item],
              }))}
              label="Stav"
            />
          </div>
          {requests.length === 0 ? (
            <Empty adminEmail={adminEmail} state={state} />
          ) : (
            <Table label="Žádosti o účet">
              <TableRow columns={COLUMNS} isHead>
                <span role="columnheader">Žadatel</span>
                <span role="columnheader">Účet chce jako</span>
                <span role="columnheader">Podáno</span>
                <span role="columnheader">Stav</span>
              </TableRow>
              {requests.map((request, index) => (
                <TableRow columns={COLUMNS} isLast={index === requests.length - 1} key={request.id}>
                  <TableRowTitle
                    href={routes.admin.requests.show.href({ id: String(request.id) })}
                    sub={request.contactEmail}
                    title={`${request.firstName} ${request.lastName}`}
                  />
                  <span role="cell">{REQUEST_KIND_LABELS[request.kind]}</span>
                  <span role="cell">{calendarDate(request.verifiedAt)}</span>
                  <span role="cell">
                    <RequestStatus state={state} />
                  </span>
                </TableRow>
              ))}
            </Table>
          )}
        </Layout>
      </Document>
    )
  }
}
