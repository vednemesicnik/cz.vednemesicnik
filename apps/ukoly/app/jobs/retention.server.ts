import type { Database } from 'remix/data-table'
import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'

import { createPeopleStore } from '../data/people.server.ts'
import { deleteExpiredTasks } from '../data/retention.server.ts'
import { now } from '../domain/time.ts'

const INTERVAL_MS = 24 * 60 * 60 * 1000

/* A first sign-in writes the person a moment before the session, so one this new is left to the
   next run. */
const SIGN_IN_GRACE = Temporal.Duration.from({ hours: 1 })

/**
 * Deletes what the app promised not to keep (`architecture.md` § Background work, `security.md`
 * § Personal data): the expired sessions, the tasks and boards past their three years, and then the
 * people nothing names any more, whom either of those may have been the last to name.
 *
 * Last it erases what was deleted from the database's files, every time, whatever this run deleted:
 * an earlier run or an administrator's deletion may have met them in use. When it cannot, it throws,
 * so the job reports it and the next run tries again.
 */
export async function deleteExpired(database: Database, at: Temporal.Instant): Promise<void> {
  await sweepExpiredSessions(database, at)
  await deleteExpiredTasks(database, at)
  await createPeopleStore(database).sweep(at.subtract(SIGN_IN_GRACE))
  let isErased = await oneAtATime(database, () => eraseDeletedRows(database))
  if (!isErased) throw new Error('Deleted rows may still be in the database file')
}

/** The nightly retention (`architecture.md` § Background work): once at the start and then every day. */
export function startRetention(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(() => deleteExpired(database, now()), {
    failure: 'Tasks, people or sessions past their time may still be in the database',
    intervalMs: INTERVAL_MS,
    reportError,
  })
}
