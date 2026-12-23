import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'

import { type Environment, isUnreleased } from '../auth/environment.server.ts'
import { ACTIVITY_CHECK_JOB } from '../domain/activity-check.ts'

/* The activity question, turned on by #1734. */
const UNRELEASED: readonly string[] = [ACTIVITY_CHECK_JOB]

/** The jobs the deployment starts and lists: production has none that is not released yet. */
export function releasedJobs<Listed extends Job>(
  jobs: readonly Listed[],
  environment: Environment,
): readonly Listed[] {
  return isUnreleased(environment) ? jobs : jobs.filter(({ key }) => !UNRELEASED.includes(key))
}
