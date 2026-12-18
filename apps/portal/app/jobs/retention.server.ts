import type { Database } from 'remix/data-table'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createLinkStore } from '../data/links.server.ts'
import { createSourceAnswerStore } from '../data/source-answers.server.ts'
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

/** How long a source's last answer is kept after it came (product decision 17). */
export const SOURCE_ANSWER_DAYS = 30

/**
 * Deletes the sources' answers that came more than `SOURCE_ANSWER_DAYS` ago: after a month, a card
 * where it last stood would mislead more than no card.
 *
 * @returns How many answers went.
 */
export function sweepSourceAnswers(database: Database, at: Temporal.Instant): Promise<number> {
  return createSourceAnswerStore(database).sweep(at.subtract({ hours: 24 * SOURCE_ANSWER_DAYS }))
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
      await sweepSourceAnswers(database, at)
    },
    {
      failure: 'Removed links or old source answers were not deleted',
      intervalMs: SWEEP_INTERVAL_MS,
      reportError,
    },
  )
}
