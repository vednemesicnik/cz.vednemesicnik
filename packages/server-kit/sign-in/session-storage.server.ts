import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import type { Session, SessionStorage } from 'remix/session'
import { createSession } from 'remix/session'

import { oneAtATime } from '../database.server.ts'
import { readRow } from '../row-reader.server.ts'
import { stamp } from '../stamp.ts'

/** What an app hands its session store: its policy, and a clock for the tests. */
export type SessionStorageOptions = {
  clock?: () => Temporal.Instant
  /**
   * The signed-in address the session holds, or `null` before anybody signed in. The store
   * writes it into the `email` column, so the app can end every session of one person.
   */
  identityOf: (session: Session) => string | null
  /** How long a sign-in lasts from the moment its row is inserted. */
  lifetime: Temporal.Duration
}

/**
 * Sessions as rows of the app's `sessions` table:
 *
 * ```sql
 * CREATE TABLE sessions (
 *   id TEXT PRIMARY KEY, email TEXT, data TEXT NOT NULL,
 *   created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
 * ) STRICT;
 * ```
 *
 * A row rather than a cookie or a file, so that a session can be **ended from outside**:
 * removing a person deletes their rows by `email` in the same transaction, and the next request
 * from that browser finds nothing.
 *
 * ## The lifetime is fixed at the sign-in
 *
 * `expires_at` is written once, when the row is inserted, and no save moves it. Signing in
 * rotates the id, which inserts a new row, so the lifetime runs from that moment; the anonymous
 * row the sign-in page held before is deleted with the rotation.
 *
 * ## The store sees only the session
 *
 * `SessionStorage` is handed the cookie and the session, never the request, so the `email`
 * column comes from `identityOf`, which reads the session the app filled.
 */
export function createSqliteSessionStorage(
  database: Database,
  { clock = () => Temporal.Now.instant(), identityOf, lifetime }: SessionStorageOptions,
): SessionStorage {
  /*
   * Which row each session in flight was read from. Without it a save would be an upsert, and
   * an upsert undoes an ending: the browser's request reads its row, the person is removed,
   * the request finishes and writes the row back. Knowing the row was loaded makes the save an
   * `UPDATE` that can find nothing. Keyed by the session object and holding the id, because
   * `regenerateId` keeps the object and changes the id.
   */
  let loadedFrom = new WeakMap<Session, string>()

  async function remove(id: string): Promise<void> {
    await database.exec(sql`DELETE FROM sessions WHERE id = ${id}`)
  }

  async function write(session: Session): Promise<string | null> {
    // First: the row under an id that sign-in or sign-out rotated away is what a fixed
    // session would be replayed from.
    if (session.deleteId !== undefined) await remove(session.deleteId)

    if (session.destroyed) {
      await remove(session.id)
      return ''
    }

    if (!session.dirty) return null

    let at = clock()
    let when = stamp(at)
    await database.exec(sql`DELETE FROM sessions WHERE expires_at <= ${when}`)

    let data = JSON.stringify(session.data)
    let email = identityOf(session)

    if (loadedFrom.get(session) === session.id) {
      let updated = await database.exec(
        sql`UPDATE sessions SET data = ${data}, email = ${email}, last_seen_at = ${when} WHERE id = ${session.id}`,
      )
      // Nothing updated: the row was ended while this request ran, and the browser is told so.
      return (updated.affectedRows ?? 0) === 0 ? '' : session.id
    }

    let expiresAt = stamp(at.add(lifetime))
    await database.exec(
      sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
            VALUES (${session.id}, ${email}, ${data}, ${when}, ${expiresAt}, ${when})`,
    )
    return session.id
  }

  return {
    async read(cookie) {
      if (cookie === null || cookie === '') return createSession()

      let when = stamp(clock())
      let result = await database.exec(
        sql`SELECT data FROM sessions WHERE id = ${cookie} AND expires_at > ${when}`,
      )
      let row = result.rows?.[0]
      if (row === undefined) return createSession()

      let text = readRow('sessions', row).text('data')
      let data
      try {
        data = JSON.parse(text) as Session['data']
      } catch {
        /* The session ends: the person signs in again, where an error would refuse that browser
           every page until the row expires. */
        return createSession()
      }

      await oneAtATime(database, () =>
        database.exec(sql`UPDATE sessions SET last_seen_at = ${when} WHERE id = ${cookie}`),
      )

      let session = createSession(cookie, data)
      loadedFrom.set(session, cookie)
      return session
    },

    save(session) {
      // Every statement of a save is one turn of the app's writes (`oneAtATime`).
      return oneAtATime(database, () => write(session))
    },
  }
}
