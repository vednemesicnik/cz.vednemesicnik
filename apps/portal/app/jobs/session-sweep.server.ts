import type { Database } from 'remix/data-table'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'

import { createPeopleStore } from '../data/people.server.ts'
import { now } from '../domain/time.ts'
import { sweepRemovedLinks } from './retention.server.ts'

/** Once a day; the session storage also deletes expired rows whenever it saves one. */
export const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/* A sign-in writes the person a moment before the session, so one seen this recently is left to
   the next run. */
const SIGN_IN_GRACE = Temporal.Duration.from({ hours: 1 })

/**
 * Deletes the links removed before today, the sessions that expired and then the people nothing
 * names (`architecture.md` § Background work, `security.md` § Personal data).
 */
export async function sweepSessions(database: Database, at: Temporal.Instant): Promise<void> {
  await sweepRemovedLinks(database, at)
  await sweepExpiredSessions(database, at)
  await createPeopleStore(database).sweep(at.subtract(SIGN_IN_GRACE))
}

/** The sweep once at the start and then every day. */
export function startSessionSweep(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => sweepSessions(database, now()), {
    failure: 'Removed links, expired sessions or unnamed people were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
