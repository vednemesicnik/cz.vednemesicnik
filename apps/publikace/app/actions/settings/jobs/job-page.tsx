import type { Handle } from 'remix/component'

import { JobDetail, type JobDetailProps } from '@vednemesicnik/ui/job-detail/component.tsx'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import type { PanelPerson } from '../../../ui/panel/component.tsx'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import type { DriveStatus } from '../../issues/overview-page.tsx'
import { Document } from '../../document.tsx'

export type JobPageProps = Omit<JobDetailProps, 'jobsHref'> & {
  driveAccount: { expectedEmail: string; status: DriveStatus }
  person: PanelPerson
  toasts?: readonly ToastMessage[]
}

/**
 * `/settings/jobs/{job}` (`14e`): what the job reported, one run a line, for the last days the
 * foot names. The technical text is the job's own and waits under a disclosure: the sentence above
 * it is the one that tells the editors where they stand.
 */
export function JobPage(handle: Handle<JobPageProps>) {
  return () => {
    let { callout, driveAccount, history, name, neverText, person, start, toasts } = handle.props

    return (
      <Document title={name}>
        <Layout
          active="settings"
          driveAccount={driveAccount}
          person={person}
          title={name}
          toasts={toasts}
        >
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
