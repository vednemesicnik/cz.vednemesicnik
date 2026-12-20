import type { Database } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createRequestStore } from '../data/requests.server.ts'
import { now } from '../domain/time.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { SWEEP_INTERVAL_MS } from './session-sweep.server.ts'

/** How long a decided request is kept after the decision (product decision 7). */
const KEPT_FOR = Temporal.Duration.from({ months: 6 })

/**
 * Deletes the requests decided more than six months ago, with their history. Months are
 * calendar months, counted in UTC. Answers how many went.
 */
export function sweepDecided(database: Database, at: Temporal.Instant = now()): Promise<number> {
  let before = at.toZonedDateTimeISO('UTC').subtract(KEPT_FOR).toInstant()
  return createRequestStore(database).sweepDecided(before)
}

/** The nightly retention (architecture § Background work): once at the start and then every day. */
export function startRetention(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => sweepDecided(database), {
    failure: 'Decided requests were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
