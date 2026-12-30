import type { Database } from 'remix/data-table'

import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'

import { sweepPeople } from '../data/people.server.ts'
import { now } from '../domain/time.ts'

const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/** Deletes the sessions that expired and then the people nothing names, whom a session kept. */
export async function sweepSessions(database: Database, at: Temporal.Instant): Promise<void> {
  await sweepExpiredSessions(database, at)
  await sweepPeople(database, at)
}

/** The sweep once at the start and then every day (architecture § Background work). */
export function startSessionSweep({
  database,
  reportError,
}: {
  database: Database
  reportError: ReportError
}): PeriodicJob {
  return startPeriodicJob(() => sweepSessions(database, now()), {
    failure: 'Expired sessions or people nothing names may still be in the database',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
