import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { createController } from 'remix/router'

import type { JobRunStore } from '../../../data/job-runs.server.ts'
import type { JobKey } from '../../../jobs/jobs.ts'
import { routes } from '../../../routes.ts'
import { createShowJobAction } from './show-job.tsx'
import { createShowJobsAction } from './show-jobs.tsx'
import { createStartJobAction } from './start-job.ts'

/** _Úlohy na pozadí_ (`16d`): the jobs, the runs of one, and _Spustit teď_, an administrator's. */
export default function createJobsController({
  runner,
  runs,
}: {
  runner: JobRunner<JobKey>
  runs: JobRunStore
}) {
  return createController(routes.settings.jobs, {
    actions: {
      index: createShowJobsAction(runs),
      show: createShowJobAction(runs),
      start: createStartJobAction(runner),
    },
  })
}
