import type { Database } from 'remix/data-table'

import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createSuggestionStore } from '../data/suggestions.server.ts'
import { now } from '../domain/time.ts'

const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/**
 * Deletes the dismissed proposals for the roster whose twelve months are over (architecture
 * § Background work): once at the start and then every day.
 */
export function startDismissalSweep({
  database,
  reportError,
}: {
  database: Database
  reportError: ReportError
}): PeriodicJob {
  let suggestions = createSuggestionStore(database)
  return startPeriodicJob(() => suggestions.sweep(now()), {
    failure: 'Expired dismissals were not deleted',
    intervalMs: SWEEP_INTERVAL_MS,
    reportError,
  })
}
