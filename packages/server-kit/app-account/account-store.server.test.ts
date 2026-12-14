import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountDatabase } from '../fixtures/account-database.ts'
import { createAccountStore } from './account-store.server.ts'

const AT = Temporal.Instant.from('2026-11-17T08:00:00Z')
const KEY = Buffer.alloc(32, 3)
const OPTIONS = { area: 'account', key: KEY, table: 'app_account' }
const CONNECTION = {
  at: AT,
  by: 'marie@vednemesicnik.test',
  email: 'app@vednemesicnik.test',
  refreshToken: 'test-refresh-token',
}

async function rowOf(database: Database): Promise<Record<string, unknown>> {
  let result = await database.exec(sql`SELECT * FROM app_account`)
  return result.rows?.[0] ?? {}
}

describe('the app account store', () => {
  it('goes from never connected to connected, keeping the token encrypted', async () => {
    let app = await accountDatabase()
    try {
      let store = createAccountStore(app.database, OPTIONS)
      assert.deepEqual(await store.state(), { status: 'not-connected' })
      assert.equal(await store.refreshToken(AT), null)

      await store.connect(CONNECTION)

      assert.deepEqual(await store.state(), {
        connectedAt: AT,
        email: CONNECTION.email,
        status: 'connected',
      })
      assert.equal(await store.refreshToken(AT), 'test-refresh-token')

      let row = await rowOf(app.database)
      assert.equal(row['connected_by'], CONNECTION.by)
      assert.ok(!String(row['refresh_token']).includes('test-refresh-token'))
    } finally {
      await app.close()
    }
  })

  it('stays disconnected from the first time, and connecting again mends it', async () => {
    let app = await accountDatabase()
    try {
      let store = createAccountStore(app.database, OPTIONS)
      await store.connect(CONNECTION)

      await store.markDisconnected(AT)
      await store.markDisconnected(AT.add({ hours: 1 }))
      assert.equal((await rowOf(app.database))['disconnected_at'], '2026-11-17T08:00:00.000Z')
      assert.equal((await store.state()).status, 'disconnected')
      assert.equal(await store.refreshToken(AT), null)

      await store.connect({ ...CONNECTION, refreshToken: 'another-refresh-token' })
      assert.equal((await store.state()).status, 'connected')
      assert.equal(await store.refreshToken(AT), 'another-refresh-token')
    } finally {
      await app.close()
    }
  })

  it('takes a token that no longer decrypts for a revoked one, and reports it', async () => {
    let app = await accountDatabase()
    try {
      let store = createAccountStore(app.database, OPTIONS)
      await store.connect(CONNECTION)

      let areas: string[] = []
      let withAnotherKey = createAccountStore(app.database, {
        ...OPTIONS,
        key: Buffer.alloc(32, 9),
        reportError: (_, area) => areas.push(area),
      })
      assert.equal(await withAnotherKey.refreshToken(AT), null)
      assert.equal((await store.state()).status, 'disconnected')
      assert.deepEqual(areas, ['account'])
    } finally {
      await app.close()
    }
  })
})
