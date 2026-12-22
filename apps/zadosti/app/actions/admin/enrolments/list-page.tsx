import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ListedEnrolment } from '../../../data/enrolments.server.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import { LISTED_STATES } from '../../../domain/request-state.ts'
import { calendarDate } from '../../../domain/time.ts'
import { waitingAge } from '../../../domain/waiting-age.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { Document } from '../../document.tsx'
import { listHref } from '../requests/list-href.ts'
import type { ListedState } from '../requests/request-status.tsx'
import { ENROLMENT_STATE_LABELS } from './enrolment-status.tsx'
import { UNCONFIRMED_LABEL } from './roster-words.ts'

export type EnrolmentListPageProps = {
  /** When the page is drawn, for the days each enrolment has waited. */
  at: Temporal.Instant
  counts: Record<ListedState, number>
  enrolments: readonly ListedEnrolment[]
  frame: AdminFrame
  /** The kind's group, which the notice of a new enrolment goes to. */
  noticeTo: string | null
  state: ListedState
}

/* The same tracks at every width, so the table never scrolls sideways (`22a`). */
const COLUMNS = 'minmax(0, 1fr) 112px'

const DAY_HEADS: Record<ListedState, string> = {
  declined: 'Nepřijato',
  done: 'Přijato',
  waiting: 'Čeká od',
}

const subStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
})

const sinceStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const ageStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

function Empty(handle: Handle<{ noticeTo: string | null; state: ListedState }>) {
  return () => {
    let { noticeTo, state } = handle.props
    if (state === 'waiting') {
      return (
        <EmptyState>
          <EmptyStateTitle>{tied`Žádná přihláška nečeká`}</EmptyStateTitle>
          <EmptyStateText>
            {tied`Přihláška se tu objeví po ověření kontaktního e-mailu kódem.`}
            {noticeTo === null
              ? null
              : tied` Upozornění na nové přihlášky se posílají na ${noticeTo}.`}
          </EmptyStateText>
        </EmptyState>
      )
    }
    return (
      <EmptyState>
        <EmptyStateTitle>
          {state === 'done' ? tied`Žádné rozhodnutí o přijetí` : tied`Žádné rozhodnutí o nepřijetí`}
        </EmptyStateTitle>
        <EmptyStateText>
          {tied`Vyřízené přihlášky tu zůstávají 6 měsíců od rozhodnutí.`}
        </EmptyStateText>
      </EmptyState>
    )
  }
}

/** What stands under the name: the address, or the roles of somebody accepted. */
function RowSub(handle: Handle<{ enrolment: ListedEnrolment; state: ListedState }>) {
  return () => {
    let { enrolment, state } = handle.props
    let { contactEmail, isUnconfirmed, roles } = enrolment
    return (
      <span mix={subStyle}>
        {state === 'done' ? (
          <span>{roles.length === 0 ? tied`žádná nová role` : roles.join(', ')}</span>
        ) : (
          <EmailAddress email={contactEmail} />
        )}
        {isUnconfirmed ? <StatusTag tone="problem">{UNCONFIRMED_LABEL}</StatusTag> : null}
      </span>
    )
  }
}

/** `22a`: the enrolments of one state, the one waiting longest first, or the newest decision. */
export function EnrolmentListPage(handle: Handle<EnrolmentListPageProps>) {
  return () => {
    let { at, counts, enrolments, frame, noticeTo, state } = handle.props
    let { id: kind, queueLabel } = ENROLMENT_KIND

    return (
      <Document title={queueLabel}>
        <Layout active={{ queue: kind }} frame={frame} title={queueLabel}>
          <ListHeader>
            <PageTitle>{queueLabel}</PageTitle>
          </ListHeader>
          {frame.isUnsure ? <MembershipUnsure about="queues" retryHref={frame.retryHref} /> : null}
          {/* In a plain block: straight in the page's column it would stretch across it. */}
          <div>
            <StateFilter
              items={LISTED_STATES.map((item) => ({
                count: counts[item],
                href: listHref({ kind, state: item }),
                isActive: item === state,
                isWaiting: item === 'waiting',
                label: ENROLMENT_STATE_LABELS[item],
              }))}
              label="Stav"
            />
          </div>
          {enrolments.length === 0 ? (
            <Empty noticeTo={noticeTo} state={state} />
          ) : (
            <Table label={queueLabel}>
              <TableRow columns={COLUMNS} isHead>
                <span role="columnheader">Zájemce</span>
                <span role="columnheader">{DAY_HEADS[state]}</span>
              </TableRow>
              {enrolments.map((enrolment, index) => (
                <TableRow
                  columns={COLUMNS}
                  isLast={index === enrolments.length - 1}
                  key={enrolment.id}
                >
                  <TableRowTitle
                    href={routes.admin.requests.show.href({ id: enrolment.id })}
                    sub={<RowSub enrolment={enrolment} state={state} />}
                    title={enrolment.name}
                  />
                  <span mix={sinceStyle} role="cell">
                    <span>{calendarDate(enrolment.since)}</span>
                    {state === 'waiting' ? (
                      <span mix={ageStyle}>{waitingAge(enrolment.since, at)}</span>
                    ) : null}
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
