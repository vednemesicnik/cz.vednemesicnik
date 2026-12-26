import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { ListedDonation } from '../../../data/donations.server.ts'
import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { calendarDate } from '../../../domain/time.ts'
import { waitingAge } from '../../../domain/waiting-age.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { QueueHeader } from '../../../ui/queue-header/component.tsx'
import { Document } from '../../document.tsx'
import type { QueuePage } from '../requests/queue-page.ts'
import { QueuePagination } from '../requests/queue-pagination.tsx'
import { requestHref } from '../requests/queue-view.ts'

export type DonationListPageProps = {
  /** When the page is drawn, for the days each request has waited. */
  at: Temporal.Instant
  queue: QueuePage<ListedDonation>
  frame: AdminFrame
  /** The kind's group, which the notice of a new request goes to. */
  noticeTo: string | null
  /** Žádosti's own address, which the link to the form is built from. */
  origin: string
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
    let { at, frame, noticeTo, origin, queue, toast } = handle.props
    let { focusedId, shown, view } = queue
    let { id, queueLabel } = DONATION_KIND

    return (
      <Document title={queueLabel}>
        <Layout active={{ queue: id }} frame={frame} title={queueLabel} toast={toast}>
          <QueueHeader kind={DONATION_KIND} origin={origin} />
          {frame.isUnsure ? <MembershipUnsure about="queues" retryHref={frame.retryHref} /> : null}
          {shown.length === 0 ? (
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
              {shown.map((donation, index) => (
                <TableRow columns={COLUMNS} isLast={index === shown.length - 1} key={donation.id}>
                  <TableRowTitle
                    href={requestHref({ id: donation.id, view })}
                    isFocused={donation.id === focusedId}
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
          <QueuePagination kind={id} queue={queue} />
        </Layout>
      </Document>
    )
  }
}
