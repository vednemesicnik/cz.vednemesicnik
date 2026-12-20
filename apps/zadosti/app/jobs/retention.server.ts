import type { Database } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createPersonStore } from '../data/people.server.ts'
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
 * Deletes the requests decided more than six months ago, with their history, and then everybody
 * who signed in whom no request, event, group change or session names any more. Months are
 * calendar months, counted in UTC. Answers how many requests went.
 */
export async function sweepDecided(
  database: Database,
  at: Temporal.Instant = now(),
): Promise<number> {
  let before = at.toZonedDateTimeISO('UTC').subtract(KEPT_FOR).toInstant()
  let deleted = await createRequestStore(database).sweepDecided(before)
  await createPersonStore(database).sweepUnnamed()
  return deleted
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
