import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { failingJobsBanner, SHOW_JOBS_LABEL } from '../../domain/jobs.ts'
import { FailingJobs } from '../../middleware/failing-jobs.server.ts'
import { routes } from '../../routes.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'

/**
 * The banner over every screen of the editors-in-chief once a job failed twice in a row or stopped
 * reporting (`14i`), shaped like the account's (`14c`): error, one action, no close, as long as
 * the state lasts. It reads those jobs from the request, so no page passes them. On _Úlohy na
 * pozadí_ itself the action goes, because the table it would open is right under it.
 */
export function JobsBanner(_handle: Handle) {
  return () => {
    let context = getContext()
    let jobs = context.get(FailingJobs)
    if (jobs.length === 0) return null

    let jobsHref = routes.settings.jobs.index.href()
    let isOnJobs = context.url.pathname === jobsHref

    return (
      <Callout tone="error">
        <p style={{ margin: isOnJobs ? 0 : '0 0 8px' }}>{failingJobsBanner(jobs)}</p>
        {isOnJobs ? null : (
          <CalloutActions>
            <ButtonLink href={jobsHref} size="sm" variant="outline">
              {SHOW_JOBS_LABEL}
            </ButtonLink>
          </CalloutActions>
        )}
      </Callout>
    )
  }
}
