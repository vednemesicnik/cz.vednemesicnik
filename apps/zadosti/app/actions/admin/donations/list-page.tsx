import type { Handle } from 'remix/component'
import { css } from 'remix/component'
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
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { ListedDonation } from '../../../data/donations.server.ts'
import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { calendarDate } from '../../../domain/time.ts'
import { waitingAge } from '../../../domain/waiting-age.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { Document } from '../../document.tsx'

export type DonationListPageProps = {
  /** When the page is drawn, for the days each request has waited. */
  at: Temporal.Instant
  donations: readonly ListedDonation[]
  frame: AdminFrame
  /** The kind's group, which the notice of a new request goes to. */
  noticeTo: string | null
  /** The report a decision left, the only trace of a deleted request. */
  toast?: PageToast
}

/* The same tracks at every width: on a phone the donor keeps 158 px (`21a`). */
const COLUMNS = 'minmax(0, 1fr) 56px 96px'

const sinceStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const ageStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/**
 * `21a`: who waits for a confirmation and since when, the one waiting longest first. There is no
 * filter by state: a request waits, and a decided one is deleted.
 */
export function DonationListPage(handle: Handle<DonationListPageProps>) {
  return () => {
    let { at, donations, frame, noticeTo, toast } = handle.props
    let { id, queueLabel } = DONATION_KIND

    return (
      <Document title={queueLabel}>
        <Layout active={{ queue: id }} frame={frame} title={queueLabel} toast={toast}>
          <ListHeader>
            <PageTitle>{queueLabel}</PageTitle>
          </ListHeader>
          {frame.isUnsure ? <MembershipUnsure about="queues" retryHref={frame.retryHref} /> : null}
          {donations.length === 0 ? (
            <EmptyState>
              <EmptyStateTitle>{tied`Žádná žádost nečeká`}</EmptyStateTitle>
              <EmptyStateText>
                {tied`Žádost se tu objeví po ověření kontaktního e-mailu kódem. `}
                {noticeTo === null
                  ? null
                  : tied`Upozornění na nové žádosti se posílají na ${noticeTo}. `}
                {tied`Vyřízené žádosti se mažou.`}
              </EmptyStateText>
            </EmptyState>
          ) : (
            <Table label={queueLabel}>
              <TableRow columns={COLUMNS} isHead>
                <span role="columnheader">Dárce</span>
                <span role="columnheader">Rok</span>
                <span role="columnheader">Čeká od</span>
              </TableRow>
              {donations.map((donation, index) => (
                <TableRow
                  columns={COLUMNS}
                  isLast={index === donations.length - 1}
                  key={donation.id}
                >
                  <TableRowTitle
                    href={routes.admin.requests.show.href({ id: donation.id })}
                    sub={<EmailAddress email={donation.contactEmail} />}
                    title={donation.name}
                  />
                  <span role="cell">{String(donation.year)}</span>
                  <span mix={sinceStyle} role="cell">
                    <span>{calendarDate(donation.verifiedAt)}</span>
                    <span mix={ageStyle}>{waitingAge(donation.verifiedAt, at)}</span>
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
