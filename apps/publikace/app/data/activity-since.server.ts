import type { Database } from 'remix/data-table'
import { and, isNull, notNull } from 'remix/data-table'

import { activitySince } from '../domain/activity.ts'
import { optionalInstant } from '../domain/time.ts'
import { activityRounds, issues } from './schema.generated.ts'

/**
 * The first day whose sign of activity counts in a year's round. Once anybody has been asked that
 * year it is the day their round keeps, so an issue closed, reopened or removed meanwhile moves it
 * for nobody.
 */
export async function readActivitySince(
  reader: Pick<Database, 'findMany' | 'findOne'>,
  year: number,
): Promise<Temporal.PlainDate> {
  let round = await reader.findOne(activityRounds, { where: { year } })
  if (round !== null) return Temporal.PlainDate.from(round.active_since)
  let closed = await reader.findMany(issues, {
    where: and(notNull(issues.closed_at), isNull(issues.removed_at)),
  })
  return activitySince(
    year,
    closed.map(({ closed_at, started_at }) => ({
      closedAt: optionalInstant(closed_at),
      startedAt: Temporal.Instant.from(started_at),
    })),
  )
}
