import type { DatabaseSync } from 'node:sqlite'
import type { Session, SessionStorage } from 'remix/session'
import { createSession } from 'remix/session'

import {
  DEVICE_SESSION_KEY,
  EDITOR_SESSION_KEY,
  SESSION_LIFETIME_HOURS,
  type StoredDevice,
  type StoredEditor,
} from '../auth/session.server.ts'
import type { AccountId } from '../domain/account.ts'
import { now } from '../domain/dates.ts'

/**
 * The session store, as rows in the invoice database.
 *
 * ## Why not the filesystem store
 *
 * `createFsSessionStorage` keeps a file per session and rewrites it with `writeFile`,
 * which truncates before it refills. Two requests carrying the same cookie could therefore
 * have one of them read an empty file and answer a bare 500. A row is written in one
 * statement, so that window does not exist — the fix is the storage, not a retry over it.
 *
 * The other half is that a file nobody can enumerate is a sign-in nobody can end. Rows are
 * what `/settings/account` lists and what *Ukončit* deletes.
 *
 * ## What the store may look at
 *
 * `SessionStorage` is handed the cookie and the session and never the request, and
 * `asyncContext()` sits below `session()`, so a save cannot reach one either. Everything
 * the columns hold therefore comes out of the session bag itself: the account from the
 * stored editor, the address and the browser from what the sign-in wrote under
 * `DEVICE_SESSION_KEY`. The row stays a function of `(id, data, now)`, with no per-request
 * state parked on a store that every request shares.
 */

type Row = Record<string, unknown>

/** What a row says about itself on `/settings/account`, before it is put into words. */
export type SignIn = {
  id: string
  lastSeenAt: Temporal.PlainDateTime
  /** Absent when the browser sent no `User-Agent` — the row is still endable. */
  userAgent: string | null
}

/**
 * Reading and ending sign-ins, which the `SessionStorage` contract has no room for.
 *
 * Every method takes the account, and every statement filters by it: the screen may only
 * ever end this account's own sessions, and that has to hold in the store rather than in
 * the controller that happens to call it today.
 */
export type SignInDirectory = {
  /** Ends every sign-in except the one asking. Answers how many went. */
  endOtherSignIns(accountId: AccountId, keepId: string): Promise<number>
  /** Answers whether there was one to end — a stale button press finds nothing. */
  endSignIn(accountId: AccountId, id: string): Promise<boolean>
  /** Unexpired sign-ins, most recently used first. */
  listSignIns(accountId: AccountId, when: Temporal.PlainDateTime): Promise<SignIn[]>
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

/**
 * The account and the device the row is stamped with, read out of the bag.
 *
 * Both are optional in the honest sense: the sign-in page has a session before anybody
 * has signed in, and signing out empties the bag again — so an anonymous row is the
 * normal case rather than a failure to record something.
 */
function project(session: Session): { accountId: AccountId | null } & StoredDevice {
  let [values] = session.data
  let editor = values[EDITOR_SESSION_KEY] as StoredEditor | undefined
  let device = values[DEVICE_SESSION_KEY] as StoredDevice | undefined

  return {
    accountId: typeof editor?.id === 'string' ? editor.id : null,
    ip: optionalText(device?.ip),
    userAgent: optionalText(device?.userAgent),
  }
}

export function createSqliteSessionStorage(
  database: DatabaseSync,
): SessionStorage & SignInDirectory {
  /*
   * Which row each session in flight was read from.
   *
   * Without it a save is an upsert, and an upsert **undoes a revoke**: browser B reads its
   * session, browser A ends it, B's request finishes and writes the row back — same id,
   * editor still in the bag, a fresh twelve hours. Ending a sign-in would work only against
   * a browser that happened to be idle, which is the opposite of the case the block exists
   * for. Knowing the row was loaded lets the save be an `UPDATE` that can find nothing.
   *
   * A `WeakMap` keyed by the session object, and the id rather than a flag: `regenerateId`
   * hands back the same object under a new id, and that new id has no row yet.
   */
  let loadedFrom = new WeakMap<Session, string>()

  function sweep(when: Temporal.PlainDateTime): void {
    database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(when.toString())
  }

  function remove(id: string): void {
    database.prepare('DELETE FROM sessions WHERE id = ?').run(id)
  }

  /*
   * Once, as the store is built, and again on every save.
   *
   * Not a scheduled job: the table is a handful of rows in a single-tenant app. The sweep
   * at construction is what a database restored from the nightly Drive snapshot needs —
   * the snapshot carries whatever sessions were live when it was taken, and those must not
   * come back to life along with the invoices.
   */
  sweep(now())

  return {
    async read(cookie) {
      if (cookie === null || cookie === '') return createSession()

      let when = now()
      let row = database
        .prepare('SELECT data FROM sessions WHERE id = :id AND expires_at > :when')
        .get({ id: cookie, when: when.toString() }) as Row | undefined

      if (row === undefined) return createSession()

      let data
      try {
        data = JSON.parse(String(row['data'])) as Session['data']
      } catch {
        // A row nobody can parse is a row nobody can use; starting a fresh session is
        // what the filesystem store did with a missing file, and it fails the same way.
        return createSession()
      }

      /* Touched on the read rather than on the save: a save happens only when something
         changed, and *naposledy aktivní* is about being here at all. */
      database
        .prepare('UPDATE sessions SET last_seen_at = :when WHERE id = :id')
        .run({ id: cookie, when: when.toString() })

      let session = createSession(cookie, data)
      loadedFrom.set(session, cookie)

      return session
    },

    async save(session) {
      // First, and whatever else follows: `regenerateId(true)` rotates at sign-in and at
      // sign-out, and the row under the old id is what a fixed session would be replayed
      // from.
      if (session.deleteId !== undefined) remove(session.deleteId)

      if (session.destroyed) {
        remove(session.id)
        return ''
      }

      if (!session.dirty) return null

      let when = now()
      sweep(when)

      /*
       * `expires_at` moves forward on every save, and that is the decision rather than a
       * side effect: twelve hours **from the last activity**, so nobody is signed out over a
       * half-written invoice. It slides because every request saves — `takeToast()` unsets a
       * key whether one was there or not, and `unset` always marks the session dirty — which
       * makes that unset the mechanism the renewal rides on. If it is ever tidied up, the
       * renewal has to be made explicit here rather than disappearing with it.
       *
       * The cookie carries the same twelve hours, from `SESSION_LIFETIME_HOURS`, so the row
       * and the browser cannot disagree about when a sign-in is over.
       */
      let { accountId, ip, userAgent } = project(session)
      let values = {
        accountId,
        data: JSON.stringify(session.data),
        expiresAt: when.add({ hours: SESSION_LIFETIME_HOURS }).toString(),
        id: session.id,
        ip,
        userAgent,
        when: when.toString(),
      }

      if (loadedFrom.get(session) === session.id) {
        let updated = database
          .prepare(
            `UPDATE sessions SET
               account_id = :accountId,
               data = :data,
               expires_at = :expiresAt,
               ip = :ip,
               last_seen_at = :when,
               user_agent = :userAgent
             WHERE id = :id`,
          )
          .run(values)

        /* Nothing to update means the row went while this request was in flight — ended
           from another browser, or swept for having expired. Answering with an empty cookie
           is what tells this browser so; anything else would write the sign-in back. */
        return Number(updated.changes) === 0 ? '' : session.id
      }

      /* A session with no row yet: a first visit, or an id just rotated by sign-in or
         sign-out. `ON CONFLICT` is belt and braces — a fresh UUID cannot collide. */
      database
        .prepare(
          `INSERT INTO sessions
             (id, account_id, created_at, data, expires_at, ip, last_seen_at, user_agent)
           VALUES (:id, :accountId, :when, :data, :expiresAt, :ip, :when, :userAgent)
           ON CONFLICT (id) DO UPDATE SET
             account_id = excluded.account_id,
             data = excluded.data,
             expires_at = excluded.expires_at,
             ip = excluded.ip,
             last_seen_at = excluded.last_seen_at,
             user_agent = excluded.user_agent`,
        )
        .run(values)

      return session.id
    },

    async endOtherSignIns(accountId, keepId) {
      let result = database
        .prepare('DELETE FROM sessions WHERE account_id = :accountId AND id <> :keepId')
        .run({ accountId, keepId })

      return Number(result.changes)
    },

    async endSignIn(accountId, id) {
      let result = database
        .prepare('DELETE FROM sessions WHERE account_id = :accountId AND id = :id')
        .run({ accountId, id })

      return Number(result.changes) > 0
    },

    async listSignIns(accountId, when) {
      let rows = database
        .prepare(
          `SELECT id, last_seen_at, user_agent FROM sessions
           WHERE account_id = :accountId AND expires_at > :when
           ORDER BY last_seen_at DESC, id ASC`,
        )
        .all({ accountId, when: when.toString() }) as unknown as Row[]

      return rows.map((row) => ({
        id: String(row['id']),
        lastSeenAt: Temporal.PlainDateTime.from(String(row['last_seen_at'])),
        userAgent: optionalText(row['user_agent']),
      }))
    },
  }
}
