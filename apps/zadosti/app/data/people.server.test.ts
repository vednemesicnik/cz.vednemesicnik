import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Database } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createPersonStore } from './people.server.ts'
import { people } from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'

async function withDatabase(run: (database: Database) => Promise<void>): Promise<void> {
  let { close, database } = openDatabase(':memory:')
  try {
    await migrateDatabase(database)
    await run(database)
  } finally {
    await close()
  }
}

describe('the people', () => {
  it('lists a person once, under the name Google gave last and the first sign-in', () =>
    withDatabase(async (database) => {
      let store = createPersonStore(database)

      let first = await store.record(` ${MARIE.toUpperCase()} `, 'Marie Horáková', AT)
      let renamed = await store.record(MARIE, 'Marie Nová', AT.add({ hours: 24 }))

      assert.deepEqual(first, { displayName: 'Marie Horáková', email: MARIE, id: first.id })
      assert.deepEqual(renamed, { ...first, displayName: 'Marie Nová' })
      assert.deepEqual(await store.find(MARIE), renamed)
      let rows = await database.findMany(people)
      assert.deepEqual(
        rows.map((row) => row.first_seen_at),
        ['2026-12-01T08:00:00.000Z'],
      )
    }))

  it('keeps the stored name at a sign-in that brings none', () =>
    withDatabase(async (database) => {
      let store = createPersonStore(database)
      let known = await store.record(MARIE, 'Marie Horáková', AT)

      assert.deepEqual(await store.record(MARIE, null, AT.add({ hours: 24 })), known)
      assert.deepEqual(await store.find(MARIE), known)
    }))

  it('answers nobody for an address that never signed in, and no name for a person without one', () =>
    withDatabase(async (database) => {
      let store = createPersonStore(database)
      let unnamed = await store.record('jana.novakova@vednemesicnik.test', null, AT)

      assert.equal(await store.find(MARIE), null)
      assert.equal(unnamed.displayName, null)
    }))
})
