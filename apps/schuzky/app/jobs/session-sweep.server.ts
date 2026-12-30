import { sweepPeople } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'
import type { Database } from 'remix/data-table'

/**
 * Deletes the sessions that expired and then the people nothing names any more (`security.md`
 * § Personal data).
 */
export async function sweepSessions(database: Database, at: Temporal.Instant): Promise<void> {
  await sweepExpiredSessions(database, at)
  await sweepPeople(database, at)
}
