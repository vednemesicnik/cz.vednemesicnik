import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { EDITOR_SESSION_KEY } from '../auth/session.server.ts'
import { createTestApp } from '../test-app.server.ts'
import { sessions } from './schema.generated.ts'
import { createSqliteSessionStorage } from './session-storage.server.ts'

/* The store itself is the server kit's and tested there; this holds Publikace's wiring of it. */
describe('session storage', () => {
  it('stamps the row with the signed-in editor and seven days from the sign-in', async () => {
    let app = await createTestApp()
    try {
      let clock = Temporal.Instant.from('2026-11-17T08:00:00Z')
      let storage = createSqliteSessionStorage(app.database, () => clock)
      let session = await storage.read(null)
      session.set(EDITOR_SESSION_KEY, {
        authorizedUntil: 0,
        displayName: 'Eva',
        email: 'eva@vednemesicnik.test',
      })
      let id = await storage.save(session)

      let rows = await app.database.findMany(sessions)
      assert.deepEqual(
        rows.map((row) => ({ email: row.email, expires_at: row.expires_at, id: row.id })),
        [{ email: 'eva@vednemesicnik.test', expires_at: '2026-11-24T08:00:00.000Z', id }],
      )
    } finally {
      await app.close()
    }
  })
})
