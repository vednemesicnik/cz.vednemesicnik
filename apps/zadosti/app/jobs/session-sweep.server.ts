import type { Database } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'
import { now } from '../domain/time.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'

/** Once a day; the store also deletes expired rows whenever it saves one. */
export const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/** The nightly deletion of expired sessions: once at the start and then every day. */
export function startSessionSweep(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => sweepExpiredSessions(database, now()), {
    failure: 'Expired sessions were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
