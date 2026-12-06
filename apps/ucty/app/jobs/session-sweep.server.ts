import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { now, stamp } from '../domain/time.ts'
import { type PeriodicJob, startPeriodicJob } from './periodic.server.ts'

/** Once a day; the store also deletes expired rows whenever it saves one. */
export const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/** Deletes every session whose seven days are over. Answers how many went. */
export function sweepExpiredSessions(
  database: Database,
  at: Temporal.Instant = now(),
): Promise<number> {
  return oneAtATime(database, async () => {
    let result = await database.exec(sql`DELETE FROM sessions WHERE expires_at <= ${stamp(at)}`)
    return result.affectedRows ?? 0
  })
}

/** The nightly deletion of expired sessions: once at the start and then every day. */
export function startSessionSweep(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => sweepExpiredSessions(database), {
    failure: 'Expired sessions were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
