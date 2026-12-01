import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { now, stamp } from '../domain/time.ts'

/** Once a day; the store also deletes expired rows whenever it saves one. */
export const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/** Deletes every session whose seven days are over. Answers how many went. */
export async function sweepExpiredSessions(
  database: Database,
  at: Temporal.Instant = now(),
): Promise<number> {
  let result = await database.exec(sql`DELETE FROM sessions WHERE expires_at <= ${stamp(at)}`)
  return result.affectedRows ?? 0
}

export type SessionSweep = {
  /** Stops the timer and waits for a sweep in progress, so the database can close after it. */
  stop(): Promise<void>
}

/**
 * The nightly deletion of expired sessions (architecture § Background work): once at the start
 * and then every day, in the app's process. A failure is logged and reported and the next day
 * tries again; the timer never keeps the process alive.
 */
export function startSessionSweep(
  database: Database,
  { reportError }: { reportError: ReportError },
): SessionSweep {
  let running: Promise<void> = Promise.resolve()

  function sweep() {
    running = sweepExpiredSessions(database).then(
      () => {},
      (error) => {
        console.error('[jobs] Expired sessions were not deleted', error)
        reportError(error, 'jobs')
      },
    )
  }

  sweep()
  let timer = setInterval(sweep, SWEEP_INTERVAL_MS)
  timer.unref()

  return {
    async stop() {
      clearInterval(timer)
      await running
    },
  }
}
