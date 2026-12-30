import type { Database } from 'remix/data-table'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { sweepPeople } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'

import { now } from '../domain/time.ts'

/** Once a day; the session storage also deletes expired rows whenever it saves one. */
export const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/**
 * Deletes the sessions that expired and then the people nothing names (`architecture.md`
 * § Background work, `security.md` § Personal data).
 */
export async function sweepSessions(database: Database, at: Temporal.Instant): Promise<void> {
  await sweepExpiredSessions(database, at)
  await sweepPeople(database, at)
}

/** The sweep once at the start and then every day. */
export function startSessionSweep(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => sweepSessions(database, now()), {
    failure: 'Expired sessions were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
