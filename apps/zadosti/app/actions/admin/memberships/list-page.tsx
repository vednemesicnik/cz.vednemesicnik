import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { AdmissionStanding } from '../../../data/admissions.server.ts'
import type { ListedRequest } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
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
import { STANDING_LABELS } from './admission-words.ts'

export type MembershipListPageProps = {
  queue: QueuePage<ListedRequest>
  /** When the page is drawn, for the days each application has waited. */
  at: Temporal.Instant
  frame: AdminFrame
  /** The kind's group, which the notice of a new application goes to. */
  noticeTo: string | null
  /** Žádosti's own address, which the link to the form is built from. */
  origin: string
  /** The members' sheet, or `null` where the deployment has none. */
  sheetHref: string | null
  /** What is left of the admissions that are not finished, by their application. */
  standings: ReadonlyMap<string, AdmissionStanding>
  toast?: PageToast
}

/* The same tracks at every width, so the table never scrolls sideways (`23a`). */
const COLUMNS = 'minmax(0, 1fr) 112px'

const subStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
})

const sinceStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const ageStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/* `.after` in `23-Prihlasky-spolek.dc.html`. */
const afterStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.55,
  margin: 0,
})

/** The address, with a tag under it while the admission is not finished. */
function RowSub(handle: Handle<{ email: string; standing: AdmissionStanding | undefined }>) {
  return () => {
    let { email, standing } = handle.props
    return (
      <span mix={subStyle}>
        <EmailAddress email={email} />
        {standing === undefined ? null : (
          <StatusTag tone="waiting">{STANDING_LABELS[standing]}</StatusTag>
        )}
      </span>
    )
  }
}

/**
 * `23a`: the applications for membership that were sent, the one waiting longest first. None is kept
 * once it ends, so there is no filter; whoever was admitted is in the members' sheet.
 */
export function MembershipListPage(handle: Handle<MembershipListPageProps>) {
  return () => {
    let { at, frame, noticeTo, origin, queue, sheetHref, standings, toast } = handle.props
    let { focusedId, shown, view } = queue
    let { id: kind, queueLabel } = MEMBERSHIP_KIND

    return (
      <Document title={queueLabel}>
        <Layout active={{ queue: kind }} frame={frame} title={queueLabel} toast={toast}>
          <QueueHeader kind={MEMBERSHIP_KIND} origin={origin} />
          {frame.isUnsure ? <MembershipUnsure about="queues" retryHref={frame.retryHref} /> : null}
          {shown.length === 0 ? (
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
              {shown.map(({ contactEmail, firstName, id, lastName, verifiedAt }, index) => (
                <TableRow columns={COLUMNS} isLast={index === shown.length - 1} key={id}>
                  <TableRowTitle
                    href={requestHref({ id: id, view })}
                    isFocused={id === focusedId}
                    sub={<RowSub email={contactEmail} standing={standings.get(id)} />}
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
          <QueuePagination kind={kind} queue={queue} />
          {sheetHref === null ? null : (
            <p mix={afterStyle}>
              {tied`Nové členy najdete v `}
              <Link href={sheetHref} rel="noopener" target="_blank">
                {tied`tabulce členů`}
                <NewTabMark />
              </Link>
              .
            </p>
          )}
        </Layout>
      </Document>
    )
  }
}
