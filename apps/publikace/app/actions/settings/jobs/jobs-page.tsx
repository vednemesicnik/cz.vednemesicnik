import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { type JobRowView, JobsTable } from '@vednemesicnik/ui/jobs-table/component.tsx'
import { JOBS_TITLE } from '@vednemesicnik/ui/public/job-labels.ts'
import type { DriveStatus } from '../../issues/overview-page.tsx'
import { routes } from '../../../routes.ts'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Layout } from '../../../ui/layout/component.tsx'
import type { PanelPerson } from '../../../ui/panel/component.tsx'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { Document } from '../../document.tsx'

export type JobsPageProps = {
  driveAccount: { expectedEmail: string; status: DriveStatus }
  person: PanelPerson
  rows: readonly JobRowView[]
  toasts?: readonly ToastMessage[]
}

const pageStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/**
 * `/settings/jobs` (`14d`): the jobs the app knows the runs of, each with its schedule, its tag and
 * its last run. Of those in Apps Script only what they reported: the app does not see the triggers.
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
            <JobsTable rows={rows} />
          </div>
        </Layout>
      </Document>
    )
  }
}
