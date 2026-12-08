import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { JOBS_TITLE, type JobTag, SHOW_JOB_LABEL, START_LABEL } from '../../../domain/jobs.ts'
import type { JobState } from '../../../domain/job-run.ts'
import type { DriveStatus } from '../../issues/overview-page.tsx'
import { routes } from '../../../routes.ts'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Layout } from '../../../ui/layout/component.tsx'
import type { PanelPerson } from '../../../ui/panel/component.tsx'
import { StatusTag, type StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { Document } from '../../document.tsx'

/**
 * The tone of each tag, as `14d`'s table colours it. _Neběží_ is `problem` like _S chybou_: it
 * stands under the rose banner, where grey would say nobody is waiting (`14i`).
 */
export const JOB_TONES: Record<JobState['kind'], StatusTone> = {
  failed: 'problem',
  never: 'neutral',
  ok: 'done',
  running: 'running',
  stopped: 'problem',
}

export type JobRowView = {
  name: string
  /** _Zobrazit_ for a job somebody first needs to look at (`14d`). */
  showHref: string | null
  /** Where _Spustit teď_ posts, for a job that does not run and can be started (`14d`). */
  startAction: string | null
  /** `null` before the first report: the interval comes with it. */
  schedule: string | null
  state: JobState['kind']
  summary: string
  tag: JobTag
}

export type JobsPageProps = {
  driveAccount: { expectedEmail: string; status: DriveStatus }
  person: PanelPerson
  rows: readonly JobRowView[]
  toasts?: readonly ToastMessage[]
}

/* `14d`'s grid, 1.6 : 0.9 : 1.5, so the digest's longer line wraps only after its full stop
   (`tlb36tk0`); the tag's line wraps in its own column. Their minimums, three gaps of 12 px and
   the row's 2 × 8 px come to 712 px, within the 719 px from which the table no longer scrolls
   (`11a`). */
const COLUMNS = 'minmax(250px, 1.6fr) minmax(130px, 0.9fr) minmax(170px, 1.5fr) 110px'

const pageStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/**
 * `/settings/jobs` (`14d`): the jobs that report to the app, each with its schedule, its tag and
 * its last run. Only what the jobs reported: the app does not see the triggers in Apps Script.
 */
export function JobsPage(handle: Handle<JobsPageProps>) {
  return () => {
    let { driveAccount, person, rows, toasts } = handle.props

    return (
      <Document title={JOBS_TITLE}>
        <Layout
          active="settings"
          driveAccount={driveAccount}
          person={person}
          title={JOBS_TITLE}
          toasts={toasts}
        >
          <div mix={pageStyle}>
            <ParentLink href={routes.settings.index.href()}>Nastavení</ParentLink>
            <PageTitle>{JOBS_TITLE}</PageTitle>
            <Table label={JOBS_TITLE}>
              <TableRow columns={COLUMNS} isHead>
                <span role="columnheader">Úloha</span>
                <span role="columnheader">Kdy</span>
                <span role="columnheader">Poslední běh</span>
                <TableActionsHeader />
              </TableRow>
              {rows.map((row, index) => (
                <TableRow columns={COLUMNS} isLast={index === rows.length - 1}>
                  <TableRowTitle sub={row.summary} title={row.name} />
                  <span role="cell">{row.schedule ?? ''}</span>
                  <span role="cell">
                    <StatusTag detail={row.tag.detail} tone={JOB_TONES[row.state]}>
                      {row.tag.label}
                    </StatusTag>
                  </span>
                  <div role="cell">
                    {row.showHref === null ? null : (
                      <ButtonLink href={row.showHref} size="sm" variant="outline">
                        {SHOW_JOB_LABEL}
                        <span class="vdm-sr-only"> {row.name}</span>
                      </ButtonLink>
                    )}
                    {row.startAction === null ? null : (
                      <form action={row.startAction} method="post">
                        <CsrfField />
                        <Button size="sm" type="submit" variant="outline">
                          {START_LABEL}
                          <span class="vdm-sr-only"> {row.name}</span>
                        </Button>
                      </form>
                    )}
                  </div>
                </TableRow>
              ))}
            </Table>
          </div>
        </Layout>
      </Document>
    )
  }
}
