import type { Database } from 'remix/data-table'

import { createLimitStore } from '../data/limits.server.ts'

/** The longest window a limit counts in: an older row counts for nothing. */
export const LONGEST_WINDOW = Temporal.Duration.from({ hours: 1 })

/** Deletes the counted requests no limit counts any more. Answers how many went. */
export function sweepLimits(database: Database, at: Temporal.Instant): Promise<number> {
  return createLimitStore(database).sweep(at.subtract(LONGEST_WINDOW))
}
