import type { JobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { readJobDetail } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { JobDetail } from '@vednemesicnik/ui/job-detail/component.tsx'
import { createAction } from 'remix/router'

import { jobByKey } from '../../../jobs/jobs.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'

/** A job's page: how its runs of the last days ended and who started them by hand. */
export function createShowJobAction(runs: JobRunStore) {
  return createAction(routes.settings.jobs.show, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let job = jobByKey(context.params.job)
      if (job === null) return new Response('Not Found', { status: 404 })
      let { callout, history, name, neverText, start } = await readJobDetail(
        runs,
        job,
        Temporal.Now.instant(),
        routes.settings.jobs.start.href({ job: job.key }),
      )
      return context.render(
        <Layout editor={context.auth.identity} hasOwnHead section="settings" title={name}>
          <JobDetail
            callout={callout}
            history={history}
            jobsHref={routes.settings.jobs.index.href()}
            name={name}
            neverText={neverText}
            start={start}
          />
        </Layout>,
      )
    },
  })
}
