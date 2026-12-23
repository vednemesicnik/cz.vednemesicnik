import type { Database } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import type { ActivityLink } from '../auth/activity-link.server.ts'
import {
  type ActivityRound,
  type AnswerStanding,
  lastDayOf,
  outsideSince,
  standingOf,
} from '../domain/activity-answer.ts'
import { day } from '../domain/suggestion-rule.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { changeState, optionalDay } from './roster-people.server.ts'
import {
  activityNotices,
  activityRounds,
  type ActivityRoundsRow,
  rosterPeople,
  type RosterPeopleRow,
  rosterPersonRoles,
} from './schema.generated.ts'

/** What the page of a link says of the answer it gives. */
export type AnswerView = {
  /** Whether the web shows the person while they are in the newsroom. */
  hasRoles: boolean
  /** The last day the link holds; `null` while the round runs. */
  lastDay: Temporal.PlainDate | null
  name: string
  /** `null` while the person is in the newsroom or when nobody knows. */
  outsideSince: Temporal.PlainDate | null
  standing: AnswerStanding
}

export type ActivityRoundStore = {
  /** Writes the answer while it waits for it, and nothing otherwise. */
  answer(link: ActivityLink, at: Temporal.Instant): Promise<void>
  /** How the answer stands; `null` for a round that is gone, with its person or by its age. */
  view(link: ActivityLink, at: Temporal.Instant): Promise<AnswerView | null>
}

type Found = { person: RosterPeopleRow; round: ActivityRound; row: ActivityRoundsRow }

/** The day the last notice of the drop left, when the person has more addresses. */
async function readDropNoticeOn(
  database: Database,
  roundId: string,
): Promise<Temporal.PlainDate | null> {
  let notices = await database.findMany(activityNotices, {
    where: { round_id: roundId, step: 'drop' },
  })
  let sent = notices
    .flatMap((notice) => optionalInstant(notice.sent_at) ?? [])
    .toSorted(Temporal.Instant.compare)
  let last = sent.at(-1)
  return last === undefined ? null : day(last)
}

/** When the person was dropped, in any of their rounds. */
async function readDrops(database: Database, personId: string): Promise<Temporal.Instant[]> {
  let dropped = await database.findMany(activityRounds, {
    where: { outcome: 'dropped', person_id: personId },
  })
  return dropped.flatMap((row) => optionalInstant(row.ended_at) ?? [])
}

async function findRound(database: Database, roundId: string): Promise<Found | null> {
  let row = await database.find(activityRounds, roundId)
  if (row === null) return null
  let person = await database.find(rosterPeople, row.person_id)
  if (person === null) return null
  return {
    person,
    round: {
      askedOn: optionalDay(row.asked_on),
      dropNoticeOn: await readDropNoticeOn(database, roundId),
      endedAt: optionalInstant(row.ended_at),
      outcome: row.outcome,
    },
    row,
  }
}

function standingFor(
  { answer }: ActivityLink,
  { person, round }: Found,
  at: Temporal.Instant,
): AnswerStanding {
  return standingOf(answer, {
    person: { isInNewsroom: person.is_in_newsroom, leftOn: optionalDay(person.left_on) },
    round,
    today: day(at),
  })
}

/** The rounds of the activity question whether somebody is still in the newsroom (#1591). */
export function createActivityRoundStore(database: Database): ActivityRoundStore {
  return {
    answer(link, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let found = await findRound(transaction, link.roundId)
          if (found === null || standingFor(link, found, at) !== 'waiting') return
          let { person, row } = found
          let today = day(at)
          switch (link.answer) {
            case 'stay':
              /* The round alone holds the answer: it counts in this round and the next, not by its day. */
              await transaction.update(activityRounds, row.id, {
                ended_at: stamp(at),
                outcome: 'confirmed',
              })
              return
            case 'leave':
              await changeState(transaction, person, { at, by: null, isInNewsroom: false, today })
              await transaction.update(activityRounds, row.id, {
                ended_at: stamp(at),
                outcome: 'left',
              })
              return
            case 'return':
              await changeState(transaction, person, { at, by: null, isInNewsroom: true, today })
              await transaction.update(activityRounds, row.id, { outcome: 'returned' })
              return
          }
        }),
      )
    },

    async view(link, at) {
      let found = await findRound(database, link.roundId)
      if (found === null) return null
      let { person, round } = found
      return {
        hasRoles:
          (await database.count(rosterPersonRoles, { where: { person_id: person.id } })) > 0,
        lastDay: lastDayOf(link.answer, round),
        name: person.name,
        outsideSince: outsideSince(
          optionalDay(person.left_on),
          await readDrops(database, person.id),
        ),
        standing: standingFor(link, found, at),
      }
    },
  }
}
