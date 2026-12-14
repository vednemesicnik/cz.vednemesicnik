import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import type { SendNotice } from '../mail/send-notice.server.ts'
import type { JobKey } from './jobs.ts'
import { sweepLimits } from './limit-sweep.server.ts'
import { createReminders } from './reminders.server.ts'
import { sweepSessions } from './session-sweep.server.ts'

/** What a run that did not throw says of itself, for its record. */
export type JobReport = {
  /** Why the run counts as failed although it went through; `null` when it did not fail. */
  error: string | null
  /** What the job's own words on the page are made of (`job_runs.summary`). */
  summary: string | null
}

/** What each job does in one run, handed the moment it started; a throw is a failed run. */
export type JobWork = Readonly<
  Record<JobKey, (at: Temporal.Instant) => Promise<JobReport | undefined>>
>

export function createJobWork({
  database,
  origin,
  reportError,
  sendNotice,
}: {
  database: Database
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}): JobWork {
  return {
    'limit-sweep': async (at) => {
      await sweepLimits(database, at)
      return undefined
    },
    reminders: createReminders({ database, origin, reportError, sendNotice }),
    'session-sweep': async (at) => {
      await sweepSessions(database, at)
      return undefined
    },
  }
}
