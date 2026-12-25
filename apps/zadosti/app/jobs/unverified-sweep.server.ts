import type { Database } from 'remix/data-table'

import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createLimitStore } from '../data/limits.server.ts'
import { createRequestStore, OUTCOME_KEPT_FOR } from '../data/requests.server.ts'
import { DRAFT_KEPT_FOR } from '../domain/membership-form.ts'
import { now } from '../domain/time.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'

export const UNVERIFIED_SWEEP_INTERVAL_MS = 60 * 60 * 1000

/** How long an unverified request and a limit's counter are kept (product § Limits). */
const KEPT_FOR = Temporal.Duration.from({ hours: 24 })

/**
 * Deletes the requests whose code was not entered within 24 hours, with their codes, the
 * applications for membership not sent within 30 days of their code, the limits' counters older than
 * 24 hours and the outcomes kept for a lost answer older than an hour. Answers how many of each went.
 *
 * It erases what was deleted from the file every time, whatever this run deleted: the nightly
 * deletion leaves that to it, and so does a decision that found the file in use. When it cannot, it
 * throws, so the job reports it.
 */
export async function sweepUnverified(
  database: Database,
  at: Temporal.Instant = now(),
): Promise<{ events: number; outcomes: number; requests: number }> {
  let before = at.subtract(KEPT_FOR)
  let requests = createRequestStore(database)
  let deleted = {
    events: await createLimitStore(database).sweep(before),
    outcomes: await requests.sweepOutcomes(at.subtract(OUTCOME_KEPT_FOR)),
    requests: await requests.sweepUnverified(before, at.subtract(DRAFT_KEPT_FOR)),
  }
  let isErased = await oneAtATime(database, () => eraseDeletedRows(database))
  if (!isErased) throw new Error('Deleted rows may still be in the database file')
  return deleted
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
