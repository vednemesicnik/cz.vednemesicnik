import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ListedRequest } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { calendarDate } from '../../../domain/time.ts'
import { waitingAge } from '../../../domain/waiting-age.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { Document } from '../../document.tsx'

export type MembershipListPageProps = {
  applications: readonly ListedRequest[]
  /** When the page is drawn, for the days each application has waited. */
  at: Temporal.Instant
  frame: AdminFrame
  /** The kind's group, which the notice of a new application goes to. */
  noticeTo: string | null
  toast?: PageToast
}

/* The same tracks at every width, so the table never scrolls sideways (`23a`). */
const COLUMNS = 'minmax(0, 1fr) 112px'

const sinceStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const ageStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/**
 * `23a`: the applications for membership that were sent, the one waiting longest first. Waiting is
 * the only state they have, so there is no filter.
 */
export function MembershipListPage(handle: Handle<MembershipListPageProps>) {
  return () => {
    let { applications, at, frame, noticeTo, toast } = handle.props
    let { id: kind, queueLabel } = MEMBERSHIP_KIND

    return (
      <Document title={queueLabel}>
        <Layout active={{ queue: kind }} frame={frame} title={queueLabel} toast={toast}>
          <ListHeader>
            <PageTitle>{queueLabel}</PageTitle>
          </ListHeader>
          {frame.isUnsure ? <MembershipUnsure about="queues" retryHref={frame.retryHref} /> : null}
          {applications.length === 0 ? (
            <EmptyState>
              <EmptyStateTitle>{tied`Žádná přihláška nečeká`}</EmptyStateTitle>
              <EmptyStateText>
                {tied`Přihláška se tu objeví, až žadatel nahraje prohlášení.`}
                {noticeTo === null ? null : (
                  <>
                    {tied` Upozornění na nové přihlášky se posílají na `}
                    <EmailAddress email={noticeTo} />.
                  </>
                )}
              </EmptyStateText>
            </EmptyState>
          ) : (
            <Table label={queueLabel}>
              <TableRow columns={COLUMNS} isHead>
                <span role="columnheader">Žadatel</span>
                <span role="columnheader">Čeká od</span>
              </TableRow>
              {applications.map(({ contactEmail, firstName, id, lastName, verifiedAt }, index) => (
                <TableRow columns={COLUMNS} isLast={index === applications.length - 1} key={id}>
                  <TableRowTitle
                    href={routes.admin.requests.show.href({ id })}
                    sub={<EmailAddress email={contactEmail} />}
                    title={`${firstName} ${lastName}`}
                  />
                  <span mix={sinceStyle} role="cell">
                    <span>{calendarDate(verifiedAt)}</span>
                    <span mix={ageStyle}>{waitingAge(verifiedAt, at)}</span>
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
