import type { Database } from 'remix/data-table'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createGuideStore } from '../data/guides.server.ts'
import { createLinkStore } from '../data/links.server.ts'
import { now } from '../domain/time.ts'
import { SWEEP_INTERVAL_MS } from './session-sweep.server.ts'

/**
 * Deletes the links removed before today in Prague (`architecture.md` § Background work): a link
 * removed today keeps its _Vrátit_ until the day is over.
 *
 * @returns How many links went.
 */
export function sweepRemovedLinks(database: Database, at: Temporal.Instant): Promise<number> {
  let today = inPrague(at).startOfDay().toInstant()
  return createLinkStore(database).sweep(today)
}

/** How long a guide's event is kept (product decision 17). */
const GUIDE_EVENT_YEARS = 3

/**
 * Deletes a guide's events older than three years (`architecture.md` § Background work); who
 * changed the guide last stays on the guide.
 *
 * @returns How many events went.
 */
export function sweepOldGuideEvents(database: Database, at: Temporal.Instant): Promise<number> {
  let before = inPrague(at).subtract({ years: GUIDE_EVENT_YEARS }).toInstant()
  return createGuideStore(database).sweepEvents(before)
}

/** The retention (`architecture.md` § Background work): once at the start and then every day. */
export function startRetention(
  database: Database,
  { reportError }: { reportError: ReportError },
): PeriodicJob {
  return startPeriodicJob(
    async () => {
      let at = now()
      await sweepRemovedLinks(database, at)
      await sweepOldGuideEvents(database, at)
    },
    {
      failure: 'Removed links or old guide events were not deleted',
      intervalMs: SWEEP_INTERVAL_MS,
      reportError,
    },
  )
}
