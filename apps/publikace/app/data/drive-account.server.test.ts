import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { now } from '../domain/time.ts'
import { createTestApp, TEST_DRIVE_ACCOUNT } from '../test-app.server.ts'
import { createDriveAccountStore } from './drive-account.server.ts'
import { driveAccount } from './schema.generated.ts'

/** `token-stored-earlier` under the suite's key, in the form the `drive_account` table holds. */
const STORED_TOKEN = '7ovxy7nLjY0K6+KOxqpJC9WwkSPpKi00+BHiUjH5FFJFThMLzBgj1GCoOgWH2l8d'

describe('the Drive account store', () => {
  it('reads the account and the token the table already holds', async () => {
    let app = await createTestApp()
    try {
      await app.database.create(driveAccount, {
        connected_at: '2026-11-18T12:00:00.000Z',
        connected_by: 'marie@vednemesicnik.test',
        email: TEST_DRIVE_ACCOUNT,
        id: 1,
        refresh_token: STORED_TOKEN,
      })
      assert.deepEqual(await app.driveAccount.state(), {
        connectedAt: Temporal.Instant.from('2026-11-18T12:00:00Z'),
        email: TEST_DRIVE_ACCOUNT,
        status: 'connected',
      })
      assert.equal(await app.driveAccount.refreshToken(now()), 'token-stored-earlier')
    } finally {
      await app.close()
    }
  })

  it('reports a token that does not decrypt as Drive’s, in the log and to the host', async (testContext) => {
    let app = await createTestApp()
    try {
      await app.people.recordSignIn('marie@vednemesicnik.test', 'Marie Horáková', now())
      await app.driveAccount.connect({
        at: now(),
        by: 'marie@vednemesicnik.test',
        email: TEST_DRIVE_ACCOUNT,
        refreshToken: 'test-refresh-token',
      })

      let areas: string[] = []
      let lines: unknown[] = []
      testContext.mock.method(console, 'error', (line: unknown) => lines.push(line))
      let withAnotherKey = createDriveAccountStore(app.database, Buffer.alloc(32, 9), (_, area) =>
        areas.push(area),
      )
      assert.equal(await withAnotherKey.refreshToken(now()), null)
      assert.equal((await app.driveAccount.state()).status, 'disconnected')
      assert.deepEqual(areas, ['drive'])
      assert.deepEqual(lines, [
        '[drive] the stored token does not decrypt; marking the account disconnected',
      ])
    } finally {
      await app.close()
    }
  })
})
