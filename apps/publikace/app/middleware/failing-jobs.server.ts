import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware } from 'remix/router'

import type { JobRunStore } from '../data/job-runs.server.ts'
import { readFailingJobs } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import { APP_JOBS } from '../domain/jobs.ts'
import type { Person } from './auth.server.ts'

/**
 * The jobs in `APP_JOBS` whose latest runs failed twice in a row, or once for a job whose one failure
 * already alarms (the proofreaders' digest), or that stopped reporting, each once
 * and in the order of `APP_JOBS`, for the banner over every editor screen (`14i`). Read with
 * `context.get(FailingJobs)`; the banner reads it from the request it is drawn in, as the panel
 * reads `ReviewCount`, so no page has to pass it down.
 */
export const FailingJobs = createContextKey<readonly Job[]>([])

export function loadFailingJobs(
  runs: JobRunStore,
  now: () => Temporal.Instant,
): Middleware<{ key: typeof FailingJobs; property: 'failingJobs'; value: readonly Job[] }> {
  /* Only for a signed-in editor-in-chief: the sign-in and the pages behind a link draw no
     banner, and a proofreader is shown none, as it leads into Nastavení. */
  return async (context, next) => {
    let state = context.get(Auth)
    if (state?.ok === true && (state.identity as Person).isEditor) {
      context.set(FailingJobs, await readFailingJobs(runs, APP_JOBS, now()))
    }
    return next()
  }
}
