import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { roundBegunBy } from '../domain/activity-round.ts'
import { day } from '../domain/suggestion-rule.ts'
import { stamp } from '../domain/time.ts'
import { seedRound } from '../seed-activity.server.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { createTestApp, type TestApp } from '../test-app.server.ts'
import { createActivityCheckStore } from './activity-check.server.ts'
import {
  type ActivityOverviewStore,
  createActivityOverviewStore,
} from './activity-overview.server.ts'
import { changeState } from './roster-people.server.ts'
import { activityNotices, activityRounds, rosterPeople } from './schema.generated.ts'

const EVA = 'Eva Adamová'
const at = (value: string) => Temporal.Instant.from(`${value}T07:00:00Z`)
const BEGINS_ON = Temporal.PlainDate.from('2027-09-01')
const ASKED_AT = at('2027-09-01')

type Setup = {
  app: TestApp
  roundOf(roundId: string): Promise<{ ended_at: string | null; outcome: string | null } | null>
  stateOf(name: string, on: string): Promise<string | undefined>
  store: ActivityOverviewStore
}

async function withRoster(run: (setup: Setup) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    /* Whoever has just come is active, and the seed adds everybody today. */
    await app.database.query(rosterPeople).update({ came_on: null, joined_on: null })
    let store = createActivityOverviewStore(app.database)
    await run({
      app,
      roundOf: (roundId) => app.database.find(activityRounds, roundId),
      async stateOf(name, on) {
        let overview = await store.read(at(on))
        return overview?.entries.find(({ person }) => person.name === name)?.state.kind
      },
      store,
    })
  } finally {
    await app.close()
  }
}

/** Every e-mail of the round goes to the address the person has. */
async function seedWarning({ database }: TestApp, roundId: string, on: string): Promise<void> {
  await database.updateMany(
    activityNotices,
    { email: 'eva.adamova@vednemesicnik.test' },
    { where: { round_id: roundId } },
  )
  await database.create(activityNotices, {
    email: 'eva.adamova@vednemesicnik.test',
    id: newRowId(),
    round_id: roundId,
    sent_at: stamp(at(on)),
    step: 'final-warning',
    written_at: stamp(at(on)),
  })
}

describe('createActivityOverviewStore', () => {
  it('has nothing to show before the first round the app asks in', async () => {
    await withRoster(async ({ store }) => {
      assert.equal(await store.read(at('2026-12-28')), null)
      assert.equal(await store.read(at('2027-08-31')), null)
      let first = await store.read(at('2027-09-01'))
      assert.deepEqual(first?.beginsOn, Temporal.PlainDate.from('2027-09-01'))
    })
  })

  it('shows everybody in the newsroom, asked or not', async () => {
    await withRoster(async ({ app, stateOf, store }) => {
      await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      assert.equal(await stateOf(EVA, '2027-10-05'), 'waiting')
      assert.equal(await stateOf('Matyáš Kučera', '2027-10-05'), 'no-address')
      let people = await app.database.count(rosterPeople, { where: { is_in_newsroom: true } })
      assert.equal((await store.read(at('2027-10-05')))?.entries.length, people)
    })
  })

  it('leaves the previous round behind, except where it still runs', async () => {
    await withRoster(async ({ app, stateOf }) => {
      await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      await seedRound(app, {
        askedAt: ASKED_AT,
        outcome: 'left',
        personName: 'Ondřej Beneš',
      })
      assert.equal(await stateOf(EVA, '2028-03-05'), 'waiting')
      assert.equal(await stateOf('Ondřej Beneš', '2028-03-05'), undefined)
    })
  })

  it('counts whom only an answer keeps from the drop', async () => {
    await withRoster(async ({ app, store }) => {
      let roundId = await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      assert.deepEqual(await store.warned(at('2027-11-18')), [])
      await seedWarning(app, roundId, '2027-11-17')
      assert.deepEqual(await store.warned(at('2027-11-18')), [
        { dropsFrom: Temporal.PlainDate.from('2027-11-24'), name: EVA },
      ])
      await store.confirm(roundId, at('2027-11-18'))
      assert.deepEqual(await store.warned(at('2027-11-18')), [])
    })
  })
})

describe('an editor’s answer for somebody', () => {
  it('ends the round alone, and neither this one nor the next asks the person', async () => {
    await withRoster(async ({ app, roundOf, stateOf, store }) => {
      let roundId = await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      await seedWarning(app, roundId, '2027-11-17')
      let before = await app.database.findOne(rosterPeople, { where: { name: EVA } })
      let answeredAt = at('2027-11-18')
      assert.deepEqual(await store.confirm(roundId, answeredAt), {
        beginsOn: BEGINS_ON,
        kind: 'confirmed',
        name: EVA,
      })
      assert.deepEqual(await app.database.findOne(rosterPeople, { where: { name: EVA } }), before)
      assert.equal((await roundOf(roundId))?.outcome, 'confirmed')
      assert.equal(await stateOf(EVA, '2027-11-18'), 'staying')

      let check = createActivityCheckStore(app.database)
      for (let morning of ['2027-12-01', '2028-03-01']) {
        await check.begin(at(morning))
        let { dropped, emails } = await check.nextBatch(at(morning), { size: 50, tried: new Set() })
        assert.equal(dropped, 0)
        assert.equal(
          emails.some(({ to }) => to === 'eva.adamova@vednemesicnik.test'),
          false,
        )
      }
      assert.equal(await stateOf(EVA, '2028-03-02'), 'active')
    })
  })

  it('changes nothing in a round that is over or gone', async () => {
    await withRoster(async ({ app, roundOf, store }) => {
      let roundId = await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      let first = at('2027-10-01')
      await store.confirm(roundId, first)
      assert.deepEqual(await store.confirm(roundId, at('2027-10-02')), {
        beginsOn: BEGINS_ON,
        kind: 'already',
        name: EVA,
      })
      assert.equal((await roundOf(roundId))?.ended_at, stamp(first))

      let left = await seedRound(app, {
        askedAt: ASKED_AT,
        outcome: 'left',
        personName: 'Ondřej Beneš',
      })
      assert.deepEqual(await store.confirm(left, first), { kind: 'outside', name: 'Ondřej Beneš' })
      assert.equal((await roundOf(left))?.outcome, 'left')
      assert.deepEqual(await store.confirm(newRowId(), first), { kind: 'gone' })

      let sent = await seedRound(app, {
        askedAt: ASKED_AT,
        outcome: 'active',
        personName: 'Tereza Malá',
      })
      assert.deepEqual(await store.confirm(sent, first), { kind: 'over' })
    })
  })

  it('is taken back while nothing has changed since', async () => {
    await withRoster(async ({ app, roundOf, stateOf, store }) => {
      let roundId = await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      let answeredAt = at('2027-10-01')
      await store.confirm(roundId, answeredAt)
      assert.equal(await store.reopen(roundId, at('2027-10-02')), null)
      assert.deepEqual((await store.reopen(roundId, answeredAt))?.name, EVA)
      let row = await roundOf(roundId)
      assert.equal(row?.ended_at, null)
      assert.equal(row?.outcome, null)
      assert.equal(await stateOf(EVA, '2027-10-01'), 'waiting')
      assert.equal(await store.reopen(roundId, answeredAt), null)
    })
  })

  it('is not taken back once the person left or another round runs for them', async () => {
    await withRoster(async ({ app, store }) => {
      let { database } = app
      let answeredAt = at('2027-10-01')
      let roundId = await seedRound(app, { askedAt: ASKED_AT, personName: EVA })
      await store.confirm(roundId, answeredAt)
      let next = at('2028-03-01')
      assert.deepEqual(roundBegunBy(day(next)), Temporal.PlainDate.from('2028-03-01'))
      let nextId = await seedRound(app, { askedAt: next, personName: EVA })
      assert.equal(await store.reopen(roundId, answeredAt), null)

      await database.delete(activityRounds, nextId)
      let eva = await database.findOne(rosterPeople, { where: { name: EVA } })
      await changeState(database, eva!, {
        at: next,
        by: null,
        isInNewsroom: false,
        today: day(next),
      })
      assert.equal(await store.reopen(roundId, answeredAt), null)
    })
  })
})
