import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountDatabase } from '../fixtures/account-database.ts'
import { readRow, type RowReader } from '../row-reader.server.ts'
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

async function rowOf(database: Database): Promise<RowReader> {
  let result = await database.exec(sql`SELECT * FROM app_account`)
  return readRow('app_account', result.rows?.[0] ?? {})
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
      assert.equal(row.text('connected_by'), CONNECTION.by)
      assert.ok(!row.text('refresh_token').includes('test-refresh-token'))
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
      assert.deepEqual((await rowOf(app.database)).stamp('disconnected_at'), AT)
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

  it('names the column it lacks or cannot read, without its value', async () => {
    let app = await accountDatabase()
    try {
      let store = createAccountStore(app.database, OPTIONS)
      await store.connect(CONNECTION)

      await app.database.exec(sql`UPDATE app_account SET connected_at = 'yesterday'`)
      await assert.rejects(store.state(), {
        message: 'app_account.connected_at: expected a stamp, got string',
        name: 'RowShapeError',
      })

      await store.connect(CONNECTION)
      await app.database.exec(sql`ALTER TABLE app_account RENAME COLUMN disconnected_at TO left_at`)
      let isMissing = {
        message: 'app_account.disconnected_at: no such column',
        name: 'RowShapeError',
      }
      await assert.rejects(store.state(), isMissing)
      await assert.rejects(store.refreshToken(AT), isMissing)
    } finally {
      await app.close()
    }
  })

  it('leaves the account connected when its token is missing from the row', async () => {
    let app = await accountDatabase()
    try {
      let areas: string[] = []
      let store = createAccountStore(app.database, {
        ...OPTIONS,
        reportError: (_, area) => areas.push(area),
      })
      await store.connect(CONNECTION)
      await app.database.exec(sql`ALTER TABLE app_account RENAME COLUMN refresh_token TO token`)

      await assert.rejects(store.refreshToken(AT), {
        message: 'app_account.refresh_token: no such column',
        name: 'RowShapeError',
      })
      assert.equal((await store.state()).status, 'connected')
      assert.deepEqual(areas, [])
    } finally {
      await app.close()
    }
  })
})
