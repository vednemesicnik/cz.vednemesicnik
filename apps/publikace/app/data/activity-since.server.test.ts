import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { stamp } from '../domain/time.ts'
import { seedRound } from '../seed-activity.server.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { createTestApp, seedIssue, type TestApp } from '../test-app.server.ts'
import { readActivitySince } from './activity-since.server.ts'
import { createIssueStore } from './issues.server.ts'
import { issues } from './schema.generated.ts'

const ASKED_AT = Temporal.Instant.from('2027-09-01T07:00:00Z')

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

describe('the first day whose sign of activity counts', () => {
  it('follows the issue closed last, without the open and the removed ones', () =>
    withApp(async (app) => {
      let read = async () => (await readActivitySince(app.database, 2027)).toString()
      await seedIssue(app, 'VDM_2027_4')
      assert.equal(await read(), '2027-06-01')

      await seedClosed(app, 'VDM_2027_1', '2026-11-20', '2027-02-10')
      assert.equal(await read(), '2026-11-20')

      let last = await seedClosed(app, 'VDM_2027_2', '2027-02-15', '2027-05-20')
      assert.equal(await read(), '2027-02-15')
      await app.database.update(issues, last, { removed_at: stamp(ASKED_AT) })
      assert.equal(await read(), '2026-11-20')
    }))

  it('stays for the whole round when an issue is closed, reopened or removed during it', () =>
    withApp(async (app) => {
      let read = async (year = 2027) => (await readActivitySince(app.database, year)).toString()
      let store = createIssueStore(app.database)
      await seedClosed(app, 'VDM_2027_1', '2026-11-20', '2027-02-10')
      let last = await seedClosed(app, 'VDM_2027_2', '2027-02-15', '2027-05-20')
      await seedRound(app, { askedAt: ASKED_AT, personName: 'Eva Adamová' })

      await store.reopen(last)
      assert.equal(await read(), '2027-02-15')
      await store.close(last, Temporal.Instant.from('2027-10-20T09:00:00Z'))
      assert.equal(await read(), '2027-02-15')
      await app.database.update(issues, last, { removed_at: stamp(ASKED_AT) })
      assert.equal(await read(), '2027-02-15')

      /* The next year's round works its own day out. */
      assert.equal(await read(2028), '2027-09-01')
    }))
})
