import type { Database } from 'remix/data-table'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import type { RosterPerson } from '../domain/roster.ts'
import { seedRound } from '../seed-activity.server.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { createTestApp } from '../test-app.server.ts'
import { type ActivityRoundStore, createActivityRoundStore } from './activity-rounds.server.ts'
import { createRosterStore, type RosterStore } from './roster.server.ts'
import { activityNotices, activityRounds, rosterPeople } from './schema.generated.ts'

const ASKED_AT = Temporal.Instant.from('2027-09-01T07:00:00Z')
const DROPPED_AT = Temporal.Instant.from('2027-11-24T08:00:00Z')
/* Half past midnight on 3 December in Prague. */
const ANSWERED_AT = Temporal.Instant.from('2027-12-02T23:30:00Z')
const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const EVA = 'Eva Adamová'

type Setup = {
  ask(options?: Partial<Parameters<typeof seedRound>[1]>): Promise<string>
  database: Database
  person(name?: string): Promise<RosterPerson>
  roster: RosterStore
  rounds: ActivityRoundStore
}

async function withRounds(run: (setup: Setup) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let roster = createRosterStore(app.database)
    await run({
      ask: (options) => seedRound(app, { askedAt: ASKED_AT, personName: EVA, ...options }),
      database: app.database,
      async person(name = EVA) {
        let found = (await roster.listPeople()).find((one) => one.name === name)
        if (found === undefined) throw new Error(`${name} is not on the roster.`)
        return found
      },
      roster,
      rounds: createActivityRoundStore(app.database),
    })
  } finally {
    await app.close()
  }
}

/** Every row an answer could write. */
async function everything(database: Database) {
  return {
    notices: await database.findMany(activityNotices),
    people: await database.findMany(rosterPeople),
    rounds: await database.findMany(activityRounds),
  }
}

describe('the answers to the activity question', () => {
  it('writes nothing while an answer is only viewed', () =>
    withRounds(async ({ ask, database, rounds }) => {
      let roundId = await ask()
      let before = await everything(database)
      for (let answer of ['leave', 'stay'] as const) {
        assert.deepEqual(await rounds.view({ answer, roundId }, ANSWERED_AT), {
          hasRoles: true,
          lastDay: null,
          name: EVA,
          outsideSince: null,
          standing: 'waiting',
        })
      }
      assert.deepEqual(await everything(database), before)
    }))

  it('keeps in the round alone that somebody stays, so an editor’s open form still saves', () =>
    withRounds(async ({ ask, database, person, rounds }) => {
      let roundId = await ask()
      let before = await person()
      await rounds.answer({ answer: 'stay', roundId }, ANSWERED_AT)

      assert.deepEqual(await person(), before)
      let round = await database.find(activityRounds, roundId)
      assert.equal(round?.outcome, 'confirmed')
      assert.equal(round?.ended_at, '2027-12-02T23:30:00.000Z')
    }))

  it('marks whoever leaves as outside the newsroom since today, by nobody, and nobody else', () =>
    withRounds(async ({ ask, person, roster, rounds }) => {
      let roundId = await ask()
      let before = await person()
      let others = (await roster.listPeople()).filter(({ name }) => name !== EVA)
      await rounds.answer({ answer: 'leave', roundId }, ANSWERED_AT)

      assert.deepEqual(await person(), {
        ...before,
        changedAt: ANSWERED_AT,
        changedBy: null,
        isInNewsroom: false,
        leftOn: Temporal.PlainDate.from('2027-12-03'),
      })
      assert.deepEqual(
        (await roster.listPeople()).filter(({ name }) => name !== EVA),
        others,
      )
      let view = await rounds.view({ answer: 'leave', roundId }, ANSWERED_AT)
      assert.equal(view?.standing, 'done')
      assert.deepEqual(view?.outsideSince, Temporal.PlainDate.from('2027-12-03'))
    }))

  it('lets somebody who confirmed still leave, and nobody who left come back', () =>
    withRounds(async ({ ask, person, rounds }) => {
      let roundId = await ask()
      let at = ASKED_AT.add({ hours: 24 })
      await rounds.answer({ answer: 'stay', roundId }, at)
      await rounds.answer({ answer: 'leave', roundId }, at.add({ hours: 1 }))
      assert.equal((await person()).isInNewsroom, false)
      for (let answer of ['stay', 'return'] as const) {
        await rounds.answer({ answer, roundId }, at.add({ hours: 2 }))
        assert.equal((await person()).isInNewsroom, false, answer)
      }
    }))

  it('brings back whoever was dropped, as in the newsroom since the day they first joined', () =>
    withRounds(async ({ ask, database, person, rounds }) => {
      let before = await person()
      let roundId = await ask({ endedAt: DROPPED_AT, outcome: 'dropped' })
      let view = await rounds.view({ answer: 'return', roundId }, ANSWERED_AT)
      assert.deepEqual(view?.lastDay, Temporal.PlainDate.from('2027-12-24'))
      /* The day of the drop, though the roster keeps the one before it. */
      assert.deepEqual(view?.outsideSince, Temporal.PlainDate.from('2027-11-24'))
      await rounds.answer({ answer: 'return', roundId }, ANSWERED_AT)
      assert.deepEqual(await person(), {
        ...before,
        changedAt: ANSWERED_AT,
        changedBy: null,
        cameOn: Temporal.PlainDate.from('2027-12-03'),
      })
      let round = await database.find(activityRounds, roundId)
      assert.equal(round?.outcome, 'returned')
      assert.equal(round?.ended_at, '2027-11-24T08:00:00.000Z')
    }))

  it('says the day of the drop to a link of an earlier round too', () =>
    withRounds(async ({ ask, rounds }) => {
      let earlierId = await ask({
        askedAt: ASKED_AT.subtract({ hours: 180 * 24 }),
        endedAt: ASKED_AT.subtract({ hours: 170 * 24 }),
        outcome: 'confirmed',
      })
      await ask({ endedAt: DROPPED_AT, outcome: 'dropped' })
      let view = await rounds.view({ answer: 'leave', roundId: earlierId }, ANSWERED_AT)
      assert.equal(view?.standing, 'done')
      assert.deepEqual(view?.outsideSince, Temporal.PlainDate.from('2027-11-24'))
    }))

  it('counts the days to come back from the last notice the person got', () =>
    withRounds(async ({ ask, database, rounds }) => {
      let roundId = await ask({ endedAt: DROPPED_AT, outcome: 'dropped' })
      let notice = {
        round_id: roundId,
        step: 'drop' as const,
        written_at: '2027-11-24T08:00:00.000Z',
      }
      await database.create(activityNotices, {
        ...notice,
        email: 'druha@external.test',
        id: newRowId(),
        sent_at: '2027-11-26T08:00:00.000Z',
      })
      await database.create(activityNotices, {
        ...notice,
        email: 'treti@external.test',
        id: newRowId(),
        sent_at: null,
      })
      let view = await rounds.view({ answer: 'return', roundId }, ANSWERED_AT)
      assert.deepEqual(view?.lastDay, Temporal.PlainDate.from('2027-12-26'))
    }))

  it('ends the same when the button is pressed twice, at once or later', () =>
    withRounds(async ({ ask, database, rounds }) => {
      let staying = await ask()
      let leaving = await ask({ personName: 'Ondřej Beneš' })
      let returning = await ask({
        endedAt: DROPPED_AT,
        outcome: 'dropped',
        personName: 'Jakub Novák',
      })
      for (let link of [
        { answer: 'stay', roundId: staying },
        { answer: 'leave', roundId: leaving },
        { answer: 'return', roundId: returning },
      ] as const) {
        await Promise.all([rounds.answer(link, ANSWERED_AT), rounds.answer(link, ANSWERED_AT)])
        let once = await everything(database)
        await rounds.answer(link, ANSWERED_AT.add({ hours: 48 }))
        assert.deepEqual(await everything(database), once, link.answer)
      }
    }))

  it('changes nothing by a link that expired or was overtaken by an editor', () =>
    withRounds(async ({ ask, database, person, roster, rounds }) => {
      let confirmed = await ask({ outcome: 'confirmed' })
      let dropped = await ask({
        endedAt: DROPPED_AT,
        outcome: 'dropped',
        personName: 'Jakub Novák',
      })
      let marked = await ask({ personName: 'Ondřej Beneš' })
      let { id } = await person('Ondřej Beneš')
      await roster.setState({
        at: ANSWERED_AT,
        by: MARIE,
        id,
        isInNewsroom: false,
        today: Temporal.PlainDate.from('2027-12-03'),
      })
      let before = await everything(database)
      let late = Temporal.Instant.from('2027-12-25T09:00:00Z')
      await rounds.answer({ answer: 'leave', roundId: confirmed }, late)
      await rounds.answer({ answer: 'stay', roundId: confirmed }, late)
      await rounds.answer({ answer: 'return', roundId: dropped }, late)
      await rounds.answer({ answer: 'stay', roundId: marked }, late)
      await rounds.answer({ answer: 'leave', roundId: marked }, late)
      assert.deepEqual(await everything(database), before)
    }))

  it('goes with the person who is erased, and their links with it', () =>
    withRounds(async ({ ask, database, person, roster, rounds }) => {
      let roundId = await ask()
      await roster.remove((await person()).id, ANSWERED_AT)
      assert.deepEqual(await database.findMany(activityRounds), [])
      assert.deepEqual(await database.findMany(activityNotices), [])
      assert.equal(await rounds.view({ answer: 'stay', roundId }, ANSWERED_AT), null)
      await rounds.answer({ answer: 'stay', roundId }, ANSWERED_AT)
    }))
})
