import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { readContributionsSince } from './data/active-people.server.ts'
import {
  activityNotices,
  activityRounds,
  rosterPeople,
  rosterEmails,
} from './data/schema.generated.ts'
import { type ActivityOutcome, droppedOn } from './domain/activity-answer.ts'
import type { ActivityStep } from './domain/activity-ladder.ts'
import { roundBefore, roundBegunBy } from './domain/activity-round.ts'
import { day } from './domain/suggestion-rule.ts'
import { now, stamp } from './domain/time.ts'
import { seedMorePeople } from './seed-roster.server.ts'
import type { TestApp } from './test-app.server.ts'

/** An e-mail so many days ago, `false` when the mail service never confirmed it. */
type SeededNotice = [step: ActivityStep, daysAgo: number, isConfirmed?: false]

type SeededState = {
  /** Begun in the round before the one that runs. */
  isEarlier?: true
  ended?: [outcome: ActivityOutcome, daysAgo: number]
  hasNoEmail?: true
  /** Without a round where left out. */
  notices?: readonly SeededNotice[]
}

const WARNED: SeededState = {
  notices: [
    ['question', 79],
    ['first-reminder', 51],
    ['second-reminder', 23],
    ['final-warning', 2],
  ],
}

/** One person or more for each thing a row of _Kdo pokračuje_ says (`18a`–`18c`). */
const STATES: Record<string, SeededState> = {
  'Adam Bartoš': {
    notices: [
      ['question', 29],
      ['first-reminder', 1],
    ],
  },
  'Adam Pokorný': { ended: ['confirmed', 150], isEarlier: true, notices: [['question', 170]] },
  'Adam Zeman': { ended: ['returned', 3], notices: [['question', 95]] },
  'Cyril Čapek': { notices: [['question', 5]] },
  'Cyril Šťastný': {},
  'Daniel Bartoš': {
    ended: ['dropped', 6],
    notices: [
      ['question', 90],
      ['final-warning', 13],
      ['drop', 6],
    ],
  },
  'Daniel Hrubý': { notices: [] },
  'Eva Adamová': WARNED,
  'Filip Čapek': {
    ended: ['dropped', 4],
    notices: [
      ['question', 90],
      ['final-warning', 13],
      ['drop', 4, false],
    ],
  },
  'Filip Jelínek': { isEarlier: true, notices: WARNED.notices },
  'Hynek Hrubý': {
    ended: ['dropped', 46],
    notices: [
      ['question', 130],
      ['final-warning', 53],
      ['drop', 46],
    ],
  },
  'Hynek Kolář': { notices: [['question', 2, false]] },
  'Karel Jelínek': { ended: ['left', 20], notices: [['question', 40]] },
  'Karel Pokorný': { hasNoEmail: true, notices: [['question', 40]] },
  'Klára Dvořáková': WARNED,
  'Marek Šťastný': { ended: ['confirmed', 10], notices: [['question', 40]] },
  'Matyáš Kučera': {},
  'Ondřej Beneš': WARNED,
  'Tereza Malá': {
    notices: [
      ['question', 79],
      ['first-reminder', 51],
      ['second-reminder', 23],
      ['final-warning', 2, false],
    ],
  },
}

/**
 * The round that runs with people of `seedRoster()` and more in every state the page shows, counted
 * from today; the rounds there were before go.
 */
export async function seedActivityStates(app: TestApp): Promise<void> {
  let { database } = app
  await seedMorePeople(app, { count: 42, isInNewsroom: true })
  await database.query(activityNotices).delete()
  await database.query(activityRounds).delete()
  let current = roundBegunBy(day(now()))
  let ago = (days: number) => now().subtract({ hours: days * 24 })

  /* Whoever came within a year is not asked, which those without a state of their own show. */
  await database.updateMany(
    rosterPeople,
    { came_on: day(now()).toString() },
    { where: { is_in_newsroom: true } },
  )

  for (let [name, { ended, hasNoEmail, isEarlier, notices }] of Object.entries(STATES)) {
    let person = await database.findOne(rosterPeople, { where: { name } })
    if (person === null) continue
    await database.update(rosterPeople, person.id, { came_on: null, joined_on: null })
    if (hasNoEmail === true) {
      await database.deleteMany(rosterEmails, { where: { person_id: person.id } })
    }
    if (notices === undefined) continue

    let beginsOn = isEarlier === true ? roundBefore(current) : current
    let asked = notices.find(
      ([step, , isConfirmed]) => step === 'question' && isConfirmed !== false,
    )
    let roundId = newRowId()
    await database.create(activityRounds, {
      asked_on: asked === undefined ? null : day(ago(asked[1])).toString(),
      begins_on: beginsOn.toString(),
      contributions_since: (await readContributionsSince(database, beginsOn)).toString(),
      ended_at: ended === undefined ? null : stamp(ago(ended[1])),
      id: roundId,
      outcome: ended?.[0] ?? null,
      person_id: person.id,
    })
    let addresses = await database.findMany(rosterEmails, { where: { person_id: person.id } })
    for (let [step, daysAgo, isConfirmed] of notices) {
      await database.create(activityNotices, {
        email: addresses[0]?.email ?? 'drivejsi@external.test',
        id: newRowId(),
        round_id: roundId,
        sent_at: isConfirmed === false ? null : stamp(ago(daysAgo)),
        step,
        written_at: stamp(ago(daysAgo)),
      })
    }
    if (ended?.[0] === 'dropped' || ended?.[0] === 'left') {
      let endedAt = ago(ended[1])
      let leftOn = ended[0] === 'dropped' ? droppedOn(endedAt) : day(endedAt)
      await database.update(rosterPeople, person.id, {
        is_in_newsroom: false,
        left_on: leftOn.toString(),
      })
    }
  }
}
