import type { Database } from 'remix/data-table'
import { and, inList, isNull, notNull } from 'remix/data-table'

import { activePeople, type ActivityReason } from '../domain/activity.ts'
import { contributionsSince, roundBefore } from '../domain/activity-round.ts'
import { optionalInstant } from '../domain/time.ts'
import { readContributions } from './contributions.server.ts'
import { readPeople } from './roster-people.server.ts'
import { activityRounds, issues } from './schema.generated.ts'

/**
 * The first day whose contribution counts in the round that begins on `beginsOn`. Once anybody has
 * been asked in it, it is the day their round keeps, so an issue closed, reopened or removed
 * meanwhile moves it for nobody.
 */
export async function readContributionsSince(
  database: Database,
  beginsOn: Temporal.PlainDate,
): Promise<Temporal.PlainDate> {
  let round = await database.findOne(activityRounds, { where: { begins_on: beginsOn.toString() } })
  if (round !== null) return Temporal.PlainDate.from(round.contributions_since)
  let closed = await database.findMany(issues, {
    where: and(notNull(issues.closed_at), isNull(issues.removed_at)),
  })
  return contributionsSince(
    beginsOn,
    closed.map(({ closed_at, started_at }) => ({
      closedAt: optionalInstant(closed_at),
      startedAt: Temporal.Instant.from(started_at),
    })),
  )
}

/**
 * Those in the newsroom whom the round that begins on `beginsOn` neither asks, nor reminds, nor drops,
 * as things stand now, by their ID and with why.
 */
export async function readActivePeople(
  database: Database,
  beginsOn: Temporal.PlainDate,
): Promise<Map<string, ActivityReason>> {
  let since = await readContributionsSince(database, beginsOn)
  let answered = await database.findMany(activityRounds, {
    where: and(
      inList(activityRounds.begins_on, [roundBefore(beginsOn).toString(), beginsOn.toString()]),
      { outcome: 'confirmed' },
    ),
  })
  /* From the day before in UTC, which is earlier than the first day in Prague begins. */
  let from = since.subtract({ days: 1 }).toZonedDateTime('UTC').toInstant()
  return activePeople({
    answered: new Set(answered.map(({ person_id }) => person_id)),
    beginsOn,
    contributions: await readContributions(database, from),
    contributionsSince: since,
    people: await readPeople(database),
  })
}
