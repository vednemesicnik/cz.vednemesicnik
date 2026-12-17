import type { Database } from 'remix/data-table'
import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

import { createLinkStore } from '../data/links.server.ts'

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
