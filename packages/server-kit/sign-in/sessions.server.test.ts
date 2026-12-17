import { sql } from 'remix/data-table'
import { createSession } from 'remix/session'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { openDatabase } from '../database.server.ts'
import { signInSessions } from './sessions.server.ts'

const ENVIRONMENT = { NODE_ENV: 'test', SESSION_SECRET: 'test-secret' }

const SESSIONS = signInSessions({
  identityKey: 'person',
  lifetime: Temporal.Duration.from({ hours: 7 * 24 }),
  path: '/admin',
  prefix: 'app',
})

describe('signInSessions', () => {
  it('names both cookies by the prefix and sends them under the path', async () => {
    let session = await SESSIONS.createSessionCookie(ENVIRONMENT).serialize('id')
    let marker = await SESSIONS.createSignedInUntilCookie(ENVIRONMENT).serialize('until')
    assert.match(session, /^app_session=.*; Path=\/admin(;|$)/)
    assert.match(marker, /^app_signed_in_until=.*; Path=\/admin(;|$)/)
  })

  it('reads the identity’s address off the key it was given, and nothing off another', () => {
    let session = createSession()
    assert.equal(SESSIONS.sessionIdentity(session), null)
    session.set('user', { email: 'eva.mala@vednemesicnik.test' })
    assert.equal(SESSIONS.sessionIdentity(session), null)
    session.set('person', { displayName: 'Eva Malá', email: 'eva.mala@vednemesicnik.test' })
    assert.equal(SESSIONS.sessionIdentity(session), 'eva.mala@vednemesicnik.test')
  })

  it('writes the address into the row’s `email` and the lifetime into its expiry', async () => {
    let { close, database } = openDatabase(':memory:')
    try {
      await database.exec(sql`CREATE TABLE sessions (
        id TEXT PRIMARY KEY, email TEXT, data TEXT NOT NULL,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
      ) STRICT`)
      let storage = SESSIONS.createSessionStorage(database, () =>
        Temporal.Instant.from('2026-12-17T08:00:00Z'),
      )

      let session = await storage.read(null)
      session.set('person', { displayName: 'Eva Malá', email: 'eva.mala@vednemesicnik.test' })
      await storage.save(session)

      let rows = await database.exec(sql`SELECT email, expires_at FROM sessions`)
      assert.deepEqual(rows.rows, [
        { email: 'eva.mala@vednemesicnik.test', expires_at: '2026-12-24T08:00:00.000Z' },
      ])
    } finally {
      await close()
    }
  })
})
