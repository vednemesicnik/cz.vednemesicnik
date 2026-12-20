import type { Database } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createLimitStore } from '../data/limits.server.ts'
import { createRequestStore, OUTCOME_KEPT_FOR } from '../data/requests.server.ts'
import { now } from '../domain/time.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'

export const UNVERIFIED_SWEEP_INTERVAL_MS = 60 * 60 * 1000

/** How long an unverified request and a limit's counter are kept (product § Limits). */
const KEPT_FOR = Temporal.Duration.from({ hours: 24 })

/**
 * Deletes the requests whose code was not entered within 24 hours, with their codes, the limits'
 * counters older than 24 hours and the outcomes kept for a lost answer older than an hour.
 * Answers how many of each went.
 */
export async function sweepUnverified(
  database: Database,
  at: Temporal.Instant = now(),
): Promise<{ events: number; outcomes: number; requests: number }> {
  let before = at.subtract(KEPT_FOR)
  let requests = createRequestStore(database)
  return {
    events: await createLimitStore(database).sweep(before),
    outcomes: await requests.sweepOutcomes(at.subtract(OUTCOME_KEPT_FOR)),
    requests: await requests.sweepUnverified(before),
  }
}

/** The hourly deletion (architecture § Background work): once at the start and then every hour. */
export function startUnverifiedSweep(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => sweepUnverified(database), {
    failure: 'Unverified requests were not deleted',
    intervalMs: UNVERIFIED_SWEEP_INTERVAL_MS,
    reportError,
  })
}
