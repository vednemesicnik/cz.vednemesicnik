import type { Database } from 'remix/data-table'
import { and, eq, inList, isNull, notNull, or } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import {
  activityOverview,
  type OverviewEntry,
  type OverviewRound,
} from '../domain/activity-overview.ts'
import { type WarnedPerson, warnedPeople } from '../domain/activity-list.ts'
import { FIRST_ROUND, roundBegunBy } from '../domain/activity-round.ts'
import { day } from '../domain/suggestion-rule.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { readActivePeople } from './active-people.server.ts'
import { optionalDay, readPeople } from './roster-people.server.ts'
import {
  activityNotices,
  type ActivityNoticesRow,
  activityRounds,
  type ActivityRoundsRow,
  rosterPeople,
} from './schema.generated.ts'

export type ActivityOverview = {
  /** The first day of the round that runs. */
  beginsOn: Temporal.PlainDate
  entries: readonly OverviewEntry[]
}

export type ConfirmOutcome =
  | { kind: 'gone' }
  /** `already` when they have answered so meanwhile; `beginsOn` is the first day of their round. */
  | { beginsOn: Temporal.PlainDate; kind: 'already' | 'confirmed'; name: string }
  | { kind: 'outside'; name: string }
  /** Their round ended otherwise, though they are in the newsroom. */
  | { kind: 'over' }

/**
 * What the editors-in-chief see of the activity question, and the one answer they give for somebody.
 * Leaving and returning are the roster's.
 */
export type ActivityOverviewStore = {
  /** Ends the person's round as their own answer that they go on would. */
  confirm(roundId: string, at: Temporal.Instant): Promise<ConfirmOutcome>
  /** The round that runs; `null` before the first one the app asks in. */
  read(at: Temporal.Instant): Promise<ActivityOverview | null>
  /**
   * Runs a round again that `confirm` ended at `endedAt`, and says whose it is; `null` when anything
   * has changed since.
   */
  reopen(
    roundId: string,
    endedAt: Temporal.Instant,
  ): Promise<{ name: string; personId: string } | null>
  /** Whom only an answer keeps from the drop, the first one due first. */
  warned(at: Temporal.Instant): Promise<WarnedPerson[]>
}

/** The round that begins on `beginsOn`, and those before it that still run or ended by a drop. */
async function readRounds(
  database: Database,
  beginsOn: Temporal.PlainDate,
): Promise<OverviewRound[]> {
  let rows = await database.findMany(activityRounds, {
    where: or(
      eq(activityRounds.begins_on, beginsOn.toString()),
      isNull(activityRounds.ended_at),
      eq(activityRounds.outcome, 'dropped'),
    ),
  })
  let written = await database.findMany(activityNotices, {
    where: inList(
      activityNotices.round_id,
      rows.map(({ id }) => id),
    ),
  })
  let notices = Map.groupBy(written, ({ round_id }) => round_id)
  return rows.map((row) => toRound(row, notices.get(row.id) ?? []))
}

function toRound(row: ActivityRoundsRow, notices: readonly ActivityNoticesRow[]): OverviewRound {
  return {
    askedOn: optionalDay(row.asked_on),
    beginsOn: Temporal.PlainDate.from(row.begins_on),
    endedAt: optionalInstant(row.ended_at),
    id: row.id,
    notices: notices.map(({ email, sent_at, step, written_at }) => {
      let sentAt = optionalInstant(sent_at)
      return {
        email,
        sentOn: sentAt === null ? null : day(sentAt),
        step,
        writtenOn: day(Temporal.Instant.from(written_at)),
      }
    }),
    outcome: row.outcome,
    personId: row.person_id,
  }
}

async function readOverview(
  database: Database,
  at: Temporal.Instant,
): Promise<ActivityOverview | null> {
  let today = day(at)
  let beginsOn = roundBegunBy(today)
  let rounds = await readRounds(database, beginsOn)
  if (rounds.length === 0 && Temporal.PlainDate.compare(beginsOn, FIRST_ROUND) < 0) return null
  let active = new Map<string, Awaited<ReturnType<typeof readActivePeople>>>()
  for (let date of [beginsOn, ...rounds.map((round) => round.beginsOn)]) {
    let key = date.toString()
    if (!active.has(key)) active.set(key, await readActivePeople(database, date))
  }
  return {
    beginsOn,
    entries: activityOverview({
      activeIn: (date) => active.get(date.toString())!,
      beginsOn,
      people: await readPeople(database),
      rounds,
      today,
    }),
  }
}

/** Whether a final warning was confirmed in a round that still runs, whatever has changed since. */
async function hasWarning(database: Database): Promise<boolean> {
  let open = await database.findMany(activityRounds, { where: isNull(activityRounds.ended_at) })
  if (open.length === 0) return false
  let warnings = await database.count(activityNotices, {
    where: and(
      eq(activityNotices.step, 'final-warning'),
      notNull(activityNotices.sent_at),
      inList(
        activityNotices.round_id,
        open.map(({ id }) => id),
      ),
    ),
  })
  return warnings > 0
}

export function createActivityOverviewStore(database: Database): ActivityOverviewStore {
  function write<T>(run: (transaction: Database) => Promise<T>): Promise<T> {
    return oneAtATime(database, () => database.transaction(run))
  }

  return {
    confirm(roundId, at) {
      return write(async (transaction) => {
        let round = await transaction.find(activityRounds, roundId)
        let person = round && (await transaction.find(rosterPeople, round.person_id))
        if (round === null || person === null) return { kind: 'gone' }
        let { is_in_newsroom, name } = person
        if (!is_in_newsroom) return { kind: 'outside', name }
        let beginsOn = Temporal.PlainDate.from(round.begins_on)
        if (round.outcome === 'confirmed') return { beginsOn, kind: 'already', name }
        if (round.ended_at !== null) return { kind: 'over' }
        await transaction.update(activityRounds, round.id, {
          ended_at: stamp(at),
          outcome: 'confirmed',
        })
        return { beginsOn, kind: 'confirmed', name }
      })
    },

    read(at) {
      return readOverview(database, at)
    },

    reopen(roundId, endedAt) {
      return write(async (transaction) => {
        let round = await transaction.find(activityRounds, roundId)
        if (round?.outcome !== 'confirmed' || round.ended_at !== stamp(endedAt)) return null
        let person = await transaction.find(rosterPeople, round.person_id)
        if (person === null || !person.is_in_newsroom) return null
        /* One round runs for a person at a time; the next one may have begun since. */
        let open = await transaction.count(activityRounds, {
          where: and(eq(activityRounds.person_id, person.id), isNull(activityRounds.ended_at)),
        })
        if (open > 0) return null
        await transaction.update(activityRounds, round.id, { ended_at: null, outcome: null })
        return { name: person.name, personId: person.id }
      })
    },

    async warned(at) {
      if (!(await hasWarning(database))) return []
      let overview = await readOverview(database, at)
      return overview === null ? [] : warnedPeople(overview.entries)
    },
  }
}
