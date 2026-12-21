import { sql } from 'remix/data-table'
import type { Session } from 'remix/session'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { oneAtATime, openDatabase } from '../database.server.ts'
import { createSqliteSessionStorage } from './session-storage.server.ts'

const LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

function identityOf(session: Session): string | null {
  let person = session.get('person') as { email?: unknown } | undefined
  return typeof person?.email === 'string' ? person.email : null
}

/** A database in memory with the table every app's sessions live in. */
async function sessionsDatabase() {
  let opened = openDatabase(':memory:')
  await opened.database.exec(sql`CREATE TABLE sessions (
    id TEXT PRIMARY KEY, email TEXT, data TEXT NOT NULL,
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
  ) STRICT`)
  return opened
}

describe('session storage', () => {
  it('keeps the expiry the row was written with, whatever later saves happen', async () => {
    let { close, database } = await sessionsDatabase()
    try {
      let clock = Temporal.Instant.from('2026-11-17T08:00:00Z')
      let storage = createSqliteSessionStorage(database, {
        clock: () => clock,
        identityOf,
        lifetime: LIFETIME,
      })

      let first = await storage.read(null)
      first.set('_csrf', 'a')
      let id = await storage.save(first)
      assert.ok(typeof id === 'string' && id !== '')

      clock = Temporal.Instant.from('2026-11-20T08:00:00Z')
      let again = await storage.read(id)
      again.set('_csrf', 'b')
      assert.equal(await storage.save(again), id)

      let row = await database.exec(sql`SELECT expires_at FROM sessions WHERE id = ${id}`)
      assert.deepEqual(row.rows, [{ expires_at: '2026-11-24T08:00:00.000Z' }])

      clock = Temporal.Instant.from('2026-11-24T08:00:00Z')
      let expired = await storage.read(id)
      assert.notEqual(expired.id, id)
    } finally {
      await close()
    }
  })

  it('does not write back a session ended while its request ran', async () => {
    let { close, database } = await sessionsDatabase()
    try {
      let storage = createSqliteSessionStorage(database, { identityOf, lifetime: LIFETIME })
      let session = await storage.read(null)
      session.set('person', { email: 'eva@vednemesicnik.test' })
      let id = await storage.save(session)
      assert.ok(typeof id === 'string')

      let inFlight = await storage.read(id)
      await database.exec(sql`DELETE FROM sessions WHERE email = ${'eva@vednemesicnik.test'}`)
      inFlight.set('_csrf', 'x')

      assert.equal(await storage.save(inFlight), '')
      let rows = await database.exec(sql`SELECT id FROM sessions`)
      assert.deepEqual(rows.rows, [])
    } finally {
      await close()
    }
  })

  it('stamps the row with the signed-in address, and deletes the row a rotation left behind', async () => {
    let { close, database } = await sessionsDatabase()
    try {
      let storage = createSqliteSessionStorage(database, { identityOf, lifetime: LIFETIME })
      let anonymous = await storage.read(null)
      anonymous.set('_csrf', 'a')
      let oldId = await storage.save(anonymous)
      assert.ok(typeof oldId === 'string')

      let session = await storage.read(oldId)
      session.regenerateId(true)
      session.set('person', { email: 'eva@vednemesicnik.test' })
      let newId = await storage.save(session)

      let rows = await database.exec(sql`SELECT id, email FROM sessions`)
      assert.deepEqual(rows.rows, [{ email: 'eva@vednemesicnik.test', id: newId }])
    } finally {
      await close()
    }
  })

  it('keeps a save out of a transaction that is still open, so its rollback leaves the row', async () => {
    let { close, database } = await sessionsDatabase()
    try {
      let storage = createSqliteSessionStorage(database, { identityOf, lifetime: LIFETIME })
      let session = await storage.read(null)
      session.set('person', { email: 'eva@vednemesicnik.test' })

      let failing = oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.exec(sql`DELETE FROM sessions`)
          await new Promise((resolve) => setImmediate(resolve))
          throw new Error('refused')
        }),
      )
      let saving = storage.save(session)

      await assert.rejects(failing, /refused/)
      let id = await saving
      let rows = await database.exec(sql`SELECT email FROM sessions WHERE id = ${String(id)}`)
      assert.deepEqual(rows.rows, [{ email: 'eva@vednemesicnik.test' }])
    } finally {
      await close()
    }
  })

  it('ends a session whose data cannot be parsed', async () => {
    let { close, database } = await sessionsDatabase()
    try {
      let storage = createSqliteSessionStorage(database, { identityOf, lifetime: LIFETIME })
      let session = await storage.read(null)
      session.set('person', { email: 'eva@vednemesicnik.test' })
      let id = await storage.save(session)
      assert.ok(typeof id === 'string')

      await database.exec(sql`UPDATE sessions SET data = '[{"person":' WHERE id = ${id}`)
      let ended = await storage.read(id)
      assert.notEqual(ended.id, id)
      assert.equal(identityOf(ended), null)
    } finally {
      await close()
    }
  })

  it('names the column when the data is no text, without its value', async () => {
    let { close, database } = openDatabase(':memory:')
    try {
      await database.exec(sql`CREATE TABLE sessions (
        id TEXT PRIMARY KEY, email TEXT, data INTEGER NOT NULL,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
      ) STRICT`)
      let at = '2026-11-17T08:00:00.000Z'
      await database.exec(sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
        VALUES ('s-1', NULL, 7, ${at}, '2026-11-24T08:00:00.000Z', ${at})`)
      let storage = createSqliteSessionStorage(database, {
        clock: () => Temporal.Instant.from(at),
        identityOf,
        lifetime: LIFETIME,
      })

      await assert.rejects(storage.read('s-1'), {
        message: 'sessions.data: expected text, got number',
        name: 'RowShapeError',
      })
    } finally {
      await close()
    }
  })
})
