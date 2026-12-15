import { type JobRowView, JobsTable } from '@vednemesicnik/ui/jobs-table/component.tsx'
import { JOBS_TITLE } from '@vednemesicnik/ui/public/job-labels.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { SignedInUser } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'

export type JobsPageProps = { rows: readonly JobRowView[]; user: SignedInUser }

const pageStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/** `/settings/jobs` (`16d`): the background jobs, each with its time and its last run. */
export function JobsPage(handle: Handle<JobsPageProps>) {
  return () => {
    let { rows, user } = handle.props

    return (
      <Document title={JOBS_TITLE}>
        <Layout active="settings" title={JOBS_TITLE} user={user}>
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
