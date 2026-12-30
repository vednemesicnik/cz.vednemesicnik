import type { Database } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createMembershipStore } from '../data/memberships.server.ts'
import { createPersonStore } from '../data/people.server.ts'
import { createRequestStore } from '../data/requests.server.ts'
import { now, pragueDate } from '../domain/time.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { SWEEP_INTERVAL_MS } from './session-sweep.server.ts'

/** How long a decided request is kept after the decision (product decision 7). */
const KEPT_FOR = Temporal.Duration.from({ months: 6 })

/**
 * Deletes the requests decided more than six months ago, with their history, the applications for
 * membership nobody admitted by their last day, and then everybody who signed in whom no request,
 * event, admission, change of Settings or session names any more. Months are calendar months; the
 * six are counted in UTC, an application's last day on the association's clock. Answers how many
 * requests went.
 */
export async function deleteExpired(
  database: Database,
  at: Temporal.Instant = now(),
): Promise<number> {
  let before = at.toZonedDateTimeISO('UTC').subtract(KEPT_FOR).toInstant()
  let decided = await createRequestStore(database).sweepDecided(before)
  let today = Temporal.PlainDate.from(pragueDate(at))
  let unadmitted = await createMembershipStore(database).sweepUnadmitted(today)
  await createPersonStore(database).sweepUnnamed()
  return decided + unadmitted
}

/** The nightly retention (architecture § Background work): once at the start and then every day. */
export function startRetention(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => deleteExpired(database), {
    failure: 'Requests past their time were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
