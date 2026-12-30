import { FailingJobs } from '@vednemesicnik/server-kit/jobs/failing-jobs.server.ts'
import { failingJobsBanner } from '@vednemesicnik/server-kit/jobs/job.ts'
import { JobsBanner as Banner } from '@vednemesicnik/ui/public/jobs-banner/component.tsx'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { routes } from '../../routes.ts'

/**
 * The banner over every screen of an administrator while a background job keeps failing or stopped
 * (`16d`). On _Úlohy na pozadí_ itself it has no action, because the table
 * it would open is right under it.
 */
export function JobsBanner(_handle: Handle) {
  return () => {
    let context = getContext()
    let jobs = context.get(FailingJobs)
    if (jobs.length === 0) return null

    let jobsHref = routes.settings.jobs.index.href()

    return (
      <Banner
        href={context.url.pathname === jobsHref ? null : jobsHref}
        text={failingJobsBanner(jobs)}
      />
    )
  }
}
