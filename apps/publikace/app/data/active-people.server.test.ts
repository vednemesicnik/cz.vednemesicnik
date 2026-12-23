import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { roundBegunBy } from '../domain/activity-round.ts'
import type { RosterPerson } from '../domain/roster.ts'
import { day } from '../domain/suggestion-rule.ts'
import { stamp } from '../domain/time.ts'
import { seedRound } from '../seed-activity.server.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { createTestApp, seedArticle, seedIssue, type TestApp } from '../test-app.server.ts'
import { readActivePeople, readContributionsSince } from './active-people.server.ts'
import { createIssueStore } from './issues.server.ts'
import { createRosterStore } from './roster.server.ts'
import { issues, rosterPeople } from './schema.generated.ts'

const SEPTEMBER = Temporal.Instant.from('2027-09-01T07:00:00Z')
const EVA = 'Eva Adamová'

const roundOf = (at: Temporal.Instant) => roundBegunBy(day(at))

async function withApp(run: (app: TestApp) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    await run(app)
  } finally {
    await app.close()
  }
}

async function seedClosed(app: TestApp, name: string, startedOn: string, closedOn: string) {
  let id = await seedIssue(app, name)
  await app.database.update(issues, id, { started_at: `${startedOn}T09:00:00.000Z` })
  await createIssueStore(app.database).close(id, Temporal.Instant.from(`${closedOn}T09:00:00Z`))
  return id
}

describe('the first day whose contribution counts', () => {
  it('follows the issue closed last, without the open and the removed ones', () =>
    withApp(async (app) => {
      let read = async () =>
        (await readContributionsSince(app.database, roundOf(SEPTEMBER))).toString()
      await seedIssue(app, 'VDM_2027_4')
      assert.equal(await read(), '2026-09-01')

      await seedClosed(app, 'VDM_2027_1', '2026-11-20', '2027-02-10')
      assert.equal(await read(), '2026-11-20')

      let last = await seedClosed(app, 'VDM_2027_2', '2027-02-15', '2027-05-20')
      assert.equal(await read(), '2027-02-15')
      await app.database.update(issues, last, { removed_at: stamp(SEPTEMBER) })
      assert.equal(await read(), '2026-11-20')
    }))

  it('stays for the whole round when an issue is closed, reopened or removed during it', () =>
    withApp(async (app) => {
      let read = async (beginsOn = roundOf(SEPTEMBER)) =>
        (await readContributionsSince(app.database, beginsOn)).toString()
      let store = createIssueStore(app.database)
      await seedClosed(app, 'VDM_2027_1', '2026-11-20', '2027-02-10')
      let last = await seedClosed(app, 'VDM_2027_2', '2027-02-15', '2027-05-20')
      await seedRound(app, { askedAt: SEPTEMBER, personName: EVA })

      await store.reopen(last)
      assert.equal(await read(), '2027-02-15')
      await store.close(last, Temporal.Instant.from('2027-10-20T09:00:00Z'))
      assert.equal(await read(), '2027-02-15')
      await app.database.update(issues, last, { removed_at: stamp(SEPTEMBER) })
      assert.equal(await read(), '2027-02-15')

      /* The next round works its own day out: the issue left was closed more than a year before it. */
      assert.equal(await read(Temporal.PlainDate.from('2028-03-01')), '2027-03-01')
    }))
})

describe('who is not asked in a round', () => {
  it('spares whoever only ever answers every other round, whenever in it they answered', () =>
    withApp(async (app) => {
      let roster = createRosterStore(app.database)
      let eva = (await roster.listPeople()).find(({ name }) => name === EVA) as RosterPerson
      await app.database.update(rosterPeople, eva.id, { confirmed_on: null, joined_on: null })
      let isActive = async (beginsOn: string) =>
        (await readActivePeople(app.database, Temporal.PlainDate.from(beginsOn))).has(eva.id)
      assert.equal(await isActive('2027-09-01'), false)

      await seedRound(app, {
        askedAt: SEPTEMBER,
        endedAt: Temporal.Instant.from('2027-11-20T09:00:00Z'),
        outcome: 'confirmed',
        personName: EVA,
      })
      assert.equal(await isActive('2027-09-01'), true)
      assert.equal(await isActive('2028-03-01'), true)
      assert.equal(await isActive('2028-09-01'), false)
    }))

  it('spares whoever contributed since the preparation of the last closed issue began', () =>
    withApp(async (app) => {
      let roster = createRosterStore(app.database)
      let eva = (await roster.listPeople()).find(({ name }) => name === EVA) as RosterPerson
      await app.database.update(rosterPeople, eva.id, { confirmed_on: null, joined_on: null })
      let isActive = async () =>
        (await readActivePeople(app.database, roundOf(SEPTEMBER))).has(eva.id)
      let authors = [{ email: eva.emails[0]!, name: EVA }]
      let id = await seedClosed(app, 'VDM_2027_2', '2027-02-15', '2027-05-20')

      /* The last minute before the day began in Prague, and the first one of it. */
      let before = Temporal.Instant.from('2027-02-14T22:59:00Z')
      await seedArticle(app, id, 'Před přípravou', { at: before, authors })
      assert.equal(await isActive(), false)
      await seedArticle(app, id, 'Po začátku', { at: before.add({ minutes: 1 }), authors })
      assert.equal(await isActive(), true)
    }))

  it('does not take a round that ended otherwise for an answer', () =>
    withApp(async (app) => {
      let roster = createRosterStore(app.database)
      let eva = (await roster.listPeople()).find(({ name }) => name === EVA) as RosterPerson
      await app.database.update(rosterPeople, eva.id, { confirmed_on: null, joined_on: null })
      await seedRound(app, { askedAt: SEPTEMBER, outcome: 'active', personName: EVA })
      assert.equal((await readActivePeople(app.database, roundOf(SEPTEMBER))).has(eva.id), false)
    }))
})
