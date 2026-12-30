import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { FailingJobs } from '@vednemesicnik/server-kit/jobs/failing-jobs.server.ts'
import { failingJobsBanner } from '@vednemesicnik/server-kit/jobs/job.ts'
import { JobsBanner as Banner } from '@vednemesicnik/ui/public/jobs-banner/component.tsx'

import { routes } from '../../routes.ts'

/**
 * The banner over every screen of the editors-in-chief once a job failed twice in a row or stopped
 * reporting (`14i`), shaped like the account's (`14c`). It reads those jobs from the request, so
 * no page passes them. On _Úlohy na pozadí_ itself the action goes, because the table it would
 * open is right under it.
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
