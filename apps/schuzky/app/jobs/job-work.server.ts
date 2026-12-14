import type { Database } from 'remix/data-table'

import type { JobKey } from './jobs.ts'
import { sweepLimits } from './limit-sweep.server.ts'
import { sweepSessions } from './session-sweep.server.ts'

/** What each job does in one run, handed the moment it started; a throw is a failed run. */
export type JobWork = Readonly<Record<JobKey, (at: Temporal.Instant) => Promise<unknown>>>

export function createJobWork(database: Database): JobWork {
  return {
    'limit-sweep': (at) => sweepLimits(database, at),
    'session-sweep': (at) => sweepSessions(database, at),
  }
}
