import { readJobDetail } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { createAction } from 'remix/router'

import type { JobRunStore } from '../../../data/job-runs.server.ts'
import { now } from '../../../domain/time.ts'
import { jobByKey } from '../../../jobs/jobs.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { JobPage } from './job-page.tsx'

/** A job's page: its runs and what a failed or a stopped one means. */
export function createShowJobAction(runs: JobRunStore) {
  return createAction(routes.settings.jobs.show, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let job = jobByKey(context.params.job)
      if (job === null) return new Response('Not Found', { status: 404 })
      let detail = await readJobDetail(
        runs,
        job,
        now(),
        routes.settings.jobs.start.href({ job: job.key }),
      )
      return context.render(
        <JobPage
          callout={detail.callout}
          history={detail.history}
          name={detail.name}
          neverText={detail.neverText}
          start={detail.start}
          user={context.auth.identity}
        />,
      )
    },
  })
}
