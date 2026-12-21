import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import type { ImportOutcome } from '../../data/roster.server.ts'
import {
  ADDED_COUNT_LABEL,
  ERASURE_WARNING,
  IMPORT_DONE_TITLE,
  IMPORT_INSTRUCTION,
  IMPORT_LEAD,
  IMPORT_NOBODY_TITLE,
  IMPORT_OTHER_LABEL,
  IMPORT_TITLE,
  KNOWN_COUNT_LABEL,
  NAMELESS_ROW,
  RESERVATIONS_LABEL,
  RESERVATIONS_NOTE,
  sheetRowLabel,
  SHOW_ROSTER_LABEL,
} from '../../domain/public/roster-import-page.ts'
import type { Reservation } from '../../domain/roster-import.ts'
import { ROSTER_TITLE } from '../../domain/roster-list.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PanelPerson } from '../../ui/panel/component.tsx'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { Document } from '../document.tsx'
import type { DriveStatus } from '../issues/overview-page.tsx'
import { ImportForm, type SheetErrors } from './public/import-form.tsx'

/** The files still to choose, with what was wrong with those sent, or what the import did. */
export type ImportView =
  | { errors: SheetErrors; hasRemovals: boolean; kind: 'form' }
  | { kind: 'done'; outcome: ImportOutcome }

export type ImportPageProps = {
  driveAccount: { expectedEmail: string; status: DriveStatus }
  person: PanelPerson & { isAdmin: boolean }
  toasts: readonly ToastMessage[]
  view: ImportView
}

const PHONE = '@media (max-width: 767.98px)'

const COLUMNS = '72px 200px minmax(0, 1fr)'

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxWidth: '640px',
})

const noteStyle = css({ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 })

const plainStyle = css({ margin: 0 })

const countsStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '4px 24px',
  listStyle: 'none',
  margin: 0,
  padding: 0,
  '& strong': { fontVariantNumeric: 'tabular-nums' },
})

const anywhereStyle = css({ minWidth: 0, overflowWrap: 'anywhere' })

const quietStyle = css({ color: 'var(--text-tertiary)' })

const actionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

const desktopOnlyStyle = css({ [PHONE]: { display: 'none' } })

const phoneListStyle = css({
  display: 'none',
  fontSize: '14px',
  lineHeight: 1.45,
  listStyle: 'none',
  margin: 0,
  overflowWrap: 'anywhere',
  padding: 0,
  [PHONE]: { display: 'block' },
  '& > li': { borderTop: '1px solid var(--border)', padding: '12px 0' },
  '& strong': { display: 'block', fontWeight: 500 },
})

function Reservations(handle: Handle<{ reservations: readonly Reservation[] }>) {
  return () => {
    let { reservations } = handle.props
    return (
      <DetailSection>
        <DetailSectionTitle>
          {RESERVATIONS_LABEL}
          <HeadingCount>{reservations.length}</HeadingCount>
        </DetailSectionTitle>
        <p mix={noteStyle}>{RESERVATIONS_NOTE}</p>
        <div mix={desktopOnlyStyle}>
          <Table isFramed label={RESERVATIONS_LABEL}>
            <TableRow columns={COLUMNS} isHead>
              <span role="columnheader">Řádek</span>
              <span role="columnheader">Jméno</span>
              <span role="columnheader">Co se stalo</span>
            </TableRow>
            {reservations.map(({ message, name, row }, index) => (
              <TableRow columns={COLUMNS} isLast={index === reservations.length - 1}>
                <TabularFigure role="cell">{row}</TabularFigure>
                {name === '' ? (
                  <span mix={quietStyle} role="cell">
                    {NAMELESS_ROW}
                  </span>
                ) : (
                  <span mix={anywhereStyle} role="cell">
                    {name}
                  </span>
                )}
                <span mix={anywhereStyle} role="cell">
                  {message}
                </span>
              </TableRow>
            ))}
          </Table>
        </div>
        <ul mix={phoneListStyle}>
          {reservations.map(({ message, name, row }) => (
            <li>
              <strong>
                {sheetRowLabel(row)} · {name === '' ? NAMELESS_ROW : name}
              </strong>
              {message}
            </li>
          ))}
        </ul>
      </DetailSection>
    )
  }
}

/** `16k`: the three counts, also when they are zero, and the rows somebody has to look at. */
function Result(handle: Handle<{ outcome: ImportOutcome }>) {
  return () => {
    let {
      outcome: { added, known, reservations },
    } = handle.props
    return (
      <div mix={columnStyle}>
        <div autofocus tabIndex={-1}>
          <Callout tone={added === 0 ? 'info' : 'success'}>
            <CalloutTitle>{added === 0 ? IMPORT_NOBODY_TITLE : IMPORT_DONE_TITLE}</CalloutTitle>
            <ul mix={countsStyle}>
              <li>
                {ADDED_COUNT_LABEL} · <strong>{added}</strong>
              </li>
              <li>
                {KNOWN_COUNT_LABEL} · <strong>{known}</strong>
              </li>
              <li>
                {RESERVATIONS_LABEL} · <strong>{reservations.length}</strong>
              </li>
            </ul>
          </Callout>
        </div>
        {reservations.length === 0 ? null : <Reservations reservations={reservations} />}
        <div mix={actionsStyle}>
          <ButtonLink href={routes.newsroom.index.href()}>{SHOW_ROSTER_LABEL}</ButtonLink>
          <ButtonLink href={routes.newsroom.askImport.href()} variant="outline">
            {IMPORT_OTHER_LABEL}
          </ButtonLink>
        </div>
      </div>
    )
  }
}

/**
 * `/newsroom/import`, the administrators' alone: the two files of the newsroom's sheet (`16j`) and
 * what their import did (`16k`), which is drawn once and kept nowhere, since the same files say the
 * same again.
 */
export function ImportPage(handle: Handle<ImportPageProps>) {
  return () => {
    let { driveAccount, person, toasts, view } = handle.props
    return (
      <Document title={IMPORT_TITLE}>
        <Layout
          active="newsroom"
          driveAccount={driveAccount}
          person={person}
          title={ROSTER_TITLE}
          toasts={toasts}
        >
          <div mix={headStyle}>
            <ParentLink href={routes.newsroom.index.href()}>{ROSTER_TITLE}</ParentLink>
            <PageTitle>{IMPORT_TITLE}</PageTitle>
            {view.kind === 'form'
              ? IMPORT_LEAD.map((paragraph) => <PageLead>{paragraph}</PageLead>)
              : null}
          </div>
          {view.kind === 'done' ? (
            <Result outcome={view.outcome} />
          ) : (
            <div mix={columnStyle}>
              {view.hasRemovals ? (
                <Callout tone="warning">
                  <p mix={plainStyle}>{ERASURE_WARNING}</p>
                </Callout>
              ) : null}
              <p mix={noteStyle}>{IMPORT_INSTRUCTION}</p>
              <ImportForm
                action={routes.newsroom.import.href()}
                cancelHref={routes.newsroom.index.href()}
                csrfToken={getCsrfToken(getContext())}
                errors={view.errors}
              />
            </div>
          )}
        </Layout>
      </Document>
    )
  }
}
