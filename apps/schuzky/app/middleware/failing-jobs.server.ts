import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import { readFailingJobs } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware } from 'remix/router'

import type { JobRunStore } from '../data/job-runs.server.ts'
import { now } from '../domain/time.ts'
import { JOBS } from '../jobs/jobs.ts'
import type { SignedInUser } from './auth.server.ts'

/**
 * The background jobs that failed twice in a row or stopped running, for the banner over every
 * screen of an administrator (`16d`); nobody else could do anything about them. The banner reads
 * them from the request it is drawn in, so no page passes them down.
 */
export const FailingJobs = createContextKey<readonly Job[]>([])

export function loadFailingJobs(
  runs: JobRunStore,
): Middleware<{ key: typeof FailingJobs; property: 'failingJobs'; value: readonly Job[] }> {
  return async (context, next) => {
    let state = context.get(Auth)
    if (state?.ok === true && (state.identity as SignedInUser).isAdmin) {
      context.set(FailingJobs, await readFailingJobs(runs, JOBS, now()))
    }
    return next()
  }
}
