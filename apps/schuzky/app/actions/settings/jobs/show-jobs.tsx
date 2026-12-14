import { readJobRows } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { createAction } from 'remix/router'

import type { JobRunStore } from '../../../data/job-runs.server.ts'
import { now } from '../../../domain/time.ts'
import { JOBS } from '../../../jobs/jobs.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { JobsPage } from './jobs-page.tsx'

/** The table of the jobs (`16d`). */
export function createShowJobsAction(runs: JobRunStore) {
  return createAction(routes.settings.jobs.index, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let rows = await readJobRows(runs, JOBS, now(), {
        showHref: (job) => routes.settings.jobs.show.href({ job }),
        startHref: (job) => routes.settings.jobs.start.href({ job }),
      })
      return context.render(<JobsPage rows={rows} user={context.auth.identity} />)
    },
  })
}
