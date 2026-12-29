import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import type { Session, SessionStorage } from 'remix/session'
import { createSession } from 'remix/session'

import {
  DEVICE_SESSION_KEY,
  EDITOR_SESSION_KEY,
  SESSION_LIFETIME_HOURS,
  type StoredDevice,
  type StoredEditor,
} from '../auth/session.server.ts'
import { sessions } from './schema.generated.ts'
import { timeFrom } from './stored-time.ts'

/*
 * The sessions as rows of the database, so that a sign-in can be listed and ended from another
 * browser (`/settings/account`). A store is handed the cookie and the session and never the
 * request, so the address in the row comes out of the session, from the stored editor.
 */

/** What a row says about itself on `/settings/account`, before it is put into words. */
export type SignIn = {
  id: string
  lastSeenAt: Temporal.PlainDateTime
  /** `null` when the browser sent no `User-Agent`. The row can still be ended. */
  userAgent: string | null
}

/**
 * Reading and ending sign-ins, which `SessionStorage` has no room for. Every method takes the
 * person's address and every statement filters by it, so nobody can end a sign-in of somebody else
 * whichever controller asks.
 */
export type SignInDirectory = {
  /** Ends every sign-in except the one asking. Answers how many went. */
  endOtherSignIns(email: string, keepId: string): Promise<number>
  /** Answers whether there was one to end: a stale button press finds nothing. */
  endSignIn(email: string, id: string): Promise<boolean>
  /** Unexpired sign-ins, most recently used first. */
  listSignIns(email: string): Promise<SignIn[]>
}

/** `null` before anybody has signed in, which the sign-in page's own session is. */
function emailOf(session: Session): string | null {
  let editor = session.data[0][EDITOR_SESSION_KEY] as StoredEditor | undefined
  return editor?.email ?? null
}

function userAgentOf(data: string): string | null {
  try {
    let [values] = JSON.parse(data) as Session['data']
    let device = values[DEVICE_SESSION_KEY] as StoredDevice | undefined
    return device?.userAgent || null
  } catch {
    return null
  }
}

async function deleteExpired(database: Database, when: Temporal.Instant): Promise<void> {
  await database.exec(sql`DELETE FROM sessions WHERE expires_at <= ${stamp(when)}`)
}

/**
 * Deletes the sessions that are over. Every save does it too; the app also awaits this at its
 * start, since a database put back from a backup brings the sessions of that day with it.
 */
export function sweepExpiredSessions(database: Database, when: Temporal.Instant): Promise<void> {
  return oneAtATime(database, () => deleteExpired(database, when))
}

/** @param clock Now, for a test that needs the hours to pass. */
export function createSqliteSessionStorage(
  database: Database,
  clock: () => Temporal.Instant = () => Temporal.Now.instant(),
): SessionStorage & SignInDirectory {
  /*
   * Which row each session in flight was read from. Without it a save would be an upsert, and an
   * upsert undoes an ending: browser B reads its session, browser A ends it, and B's request
   * finishes and writes the row back. Knowing the row was loaded makes the save an `UPDATE` that
   * can find nothing. It holds the id because `regenerateId` keeps the object and changes the id.
   */
  let loadedFrom = new WeakMap<Session, string>()

  async function remove(id: string): Promise<void> {
    await database.exec(sql`DELETE FROM sessions WHERE id = ${id}`)
  }

  async function write(session: Session): Promise<string | null> {
    // First: the row under an id that sign-in or sign-out rotated away is what a fixed session
    // would be replayed from.
    if (session.deleteId !== undefined) await remove(session.deleteId)

    if (session.destroyed) {
      await remove(session.id)
      return ''
    }

    if (!session.dirty) return null

    let at = clock()
    await deleteExpired(database, at)

    /*
     * Twelve hours from the last activity, so nobody is signed out over a half-written invoice.
     * It slides because every request saves: `takeToasts()` unsets a key whether one was there or
     * not, and that marks the session as changed. The cookie has the same twelve hours.
     */
    let expiresAt = stamp(at.add({ hours: SESSION_LIFETIME_HOURS }))
    let when = stamp(at)
    let data = JSON.stringify(session.data)
    let email = emailOf(session)

    if (loadedFrom.get(session) === session.id) {
      let updated = await database.exec(
        sql`UPDATE sessions
            SET email = ${email}, data = ${data}, expires_at = ${expiresAt}, last_seen_at = ${when}
            WHERE id = ${session.id}`,
      )
      // Nothing updated: the row was ended while this request ran, and the empty cookie tells the
      // browser so.
      return (updated.affectedRows ?? 0) === 0 ? '' : session.id
    }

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
      let row = await oneAtATime(database, async () => {
        let [found] = readTableRows(
          sessions,
          await database.exec(
            sql`SELECT * FROM sessions WHERE id = ${cookie} AND expires_at > ${when}`,
          ),
        )
        // On the read, since *naposledy aktivní* is about being here at all.
        if (found !== undefined) {
          await database.exec(sql`UPDATE sessions SET last_seen_at = ${when} WHERE id = ${cookie}`)
        }
        return found
      })
      if (row === undefined) return createSession()

      let data
      try {
        data = JSON.parse(row.data) as Session['data']
      } catch {
        // The person signs in again, where an error would refuse that browser every page.
        return createSession()
      }

      let session = createSession(cookie, data)
      loadedFrom.set(session, cookie)
      return session
    },

    save(session) {
      return oneAtATime(database, () => write(session))
    },

    async endOtherSignIns(email, keepId) {
      let ended = await oneAtATime(database, () =>
        database.exec(sql`DELETE FROM sessions WHERE email = ${email} AND id <> ${keepId}`),
      )
      return ended.affectedRows ?? 0
    },

    async endSignIn(email, id) {
      let ended = await oneAtATime(database, () =>
        database.exec(sql`DELETE FROM sessions WHERE email = ${email} AND id = ${id}`),
      )
      return (ended.affectedRows ?? 0) > 0
    },

    async listSignIns(email) {
      let result = await oneAtATime(database, () =>
        database.exec(
          sql`SELECT * FROM sessions WHERE email = ${email} AND expires_at > ${stamp(clock())}
              ORDER BY last_seen_at DESC, id`,
        ),
      )

      return readTableRows(sessions, result).map((row) => ({
        id: row.id,
        lastSeenAt: timeFrom(row.last_seen_at),
        userAgent: userAgentOf(row.data),
      }))
    },
  }
}
