import { JobDetail, type JobDetailProps } from '@vednemesicnik/ui/job-detail/component.tsx'
import type { Handle } from 'remix/component'

import type { SignedInUser } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'

export type JobPageProps = Omit<JobDetailProps, 'jobsHref'> & { user: SignedInUser }

/** `/settings/jobs/{job}`: how the job's runs of the last days ended and who started them. */
export function JobPage(handle: Handle<JobPageProps>) {
  return () => {
    let { callout, history, name, neverText, start, user } = handle.props

    return (
      <Document title={name}>
        <Layout active="settings" title={name} user={user}>
          <JobDetail
            callout={callout}
            history={history}
            jobsHref={routes.settings.jobs.index.href()}
            name={name}
            neverText={neverText}
            start={start}
          />
        </Layout>
      </Document>
    )
  }
}
