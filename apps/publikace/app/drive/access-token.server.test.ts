import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { connectDriveAccount, createTestApp } from '../test-app.server.ts'
import { createDriveToken } from './access-token.server.ts'

describe('the Drive access token', () => {
  it('logs a refresh that failed as Drive’s and leaves the account connected', async (testContext) => {
    let app = await createTestApp()
    try {
      await connectDriveAccount(app)
      let lines: unknown[] = []
      testContext.mock.method(console, 'error', (line: unknown) => lines.push(line))

      let drive = createDriveToken({
        credentials: { clientId: 'test-client', clientSecret: 'test-secret' },
        fetch: async () => Response.json({ error: 'internal_failure' }, { status: 500 }),
        store: app.driveAccount,
      })
      assert.deepEqual(await drive.token(), { ok: false, reason: 'unavailable' })
      assert.deepEqual(lines, [
        '[drive] the access token was not refreshed: HTTP 500 internal_failure',
      ])
      assert.equal((await app.driveAccount.state()).status, 'connected')
    } finally {
      await app.close()
    }
  })
})
