import { createContextKey, type Middleware, type RequestContext } from 'remix/router'

import type { Job } from './job.ts'
import type { JobRunStore } from './job-runs.server.ts'
import { readFailingJobs } from './job-screens.server.ts'

/**
 * The background jobs that keep failing or stopped reporting, each once and in the app's own order,
 * for the banner over the screens of those who look after them (`14i`). The banner reads them from
 * the request it is drawn in, so no page passes them down.
 */
export const FailingJobs = createContextKey<readonly Job[]>([])

/**
 * @param options.watchedBy The jobs the person who asks is told of, none for somebody who could do
 *   nothing about them: the app's own policy.
 */
export function loadFailingJobs(
  runs: JobRunStore,
  {
    now,
    watchedBy,
  }: {
    now: () => Temporal.Instant
    watchedBy: (context: Pick<RequestContext, 'get'>) => readonly Job[]
  },
): Middleware<{ key: typeof FailingJobs; property: 'failingJobs'; value: readonly Job[] }> {
  return async (context, next) => {
    let jobs = watchedBy(context)
    if (jobs.length > 0) context.set(FailingJobs, await readFailingJobs(runs, jobs, now()))
    return next()
  }
}
