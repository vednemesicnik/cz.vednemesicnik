import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import type { JobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { createController } from 'remix/router'

import type { JobKey } from '../../../jobs/jobs.ts'
import { routes } from '../../../routes.ts'
import { createShowJobAction } from './show-job.tsx'
import { createShowJobsAction } from './show-jobs.tsx'
import { createStartJobAction } from './start-job.ts'

export type JobsDependencies = { jobRunner: JobRunner<JobKey>; jobRuns: JobRunStore }

/** _Úlohy na pozadí_ (`9l`): the jobs, the runs of one, and _Spustit teď_. */
export default function createJobsController({ jobRunner, jobRuns }: JobsDependencies) {
  return createController(routes.settings.jobs, {
    actions: {
      index: createShowJobsAction(jobRuns),
      show: createShowJobAction(jobRuns),
      start: createStartJobAction(jobRunner),
    },
  })
}
