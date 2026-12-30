import type { JobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { readJobRows } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { JobsTable } from '@vednemesicnik/ui/jobs-table/component.tsx'
import { JOBS_TITLE } from '@vednemesicnik/ui/public/job-labels.ts'
import { createAction } from 'remix/router'

import { JOBS } from '../../../jobs/jobs.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import { SettingsSubpage } from '../settings-subpage.tsx'

/** The table of the jobs, each with its time and its last run (`9l`). */
export function createShowJobsAction(runs: JobRunStore) {
  return createAction(routes.settings.jobs.index, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let rows = await readJobRows(runs, JOBS, Temporal.Now.instant(), {
        showHref: (job) => routes.settings.jobs.show.href({ job }),
        startHref: (job) => routes.settings.jobs.start.href({ job }),
      })
      return context.render(
        <SettingsSubpage editor={context.auth.identity} isWide title={JOBS_TITLE}>
          <JobsTable rows={rows} />
        </SettingsSubpage>,
      )
    },
  })
}
