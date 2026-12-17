import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { parseStamp, stamp } from '../domain/time.ts'

/**
 * The domain users who signed in and the administrators, one table (`architecture.md` § Data
 * model).
 *
 * The rules that keep Settings usable hold **here**, not only in the screen that hides the
 * buttons: only an administrator changes who administers, nobody removes themselves, and the
 * last administrator stays. Each change checks the one asking first, inside the same transaction
 * as the change, so a role taken away a moment earlier is already seen.
 */

export type User = {
  /** When the account last became an administrator; `null` for one who is not. */
  adminSince: Temporal.Instant | null
  /** The name Google gave at the last sign-in; `null` for an administrator who has not signed in. */
  displayName: string | null
  email: string
  id: string
  isAdmin: boolean
  lastSignedInAt: Temporal.Instant | null
}

/** A user who administers, so `adminSince` is known. */
export type Administrator = User & { adminSince: Temporal.Instant }

/** Why a change was not made. `not-admin` is the one the screen explains (`16a`). */
export type RefusedChange = 'duplicate' | 'last-admin' | 'not-admin' | 'not-found' | 'self'

export type ChangeResult = { ok: false; reason: RefusedChange } | { ok: true }

export type UserStore = {
  /** Makes an account on the domain an administrator, adding its row if it never signed in. */
  addAdministrator(actor: string, email: string, when: Temporal.Instant): Promise<ChangeResult>
  find(email: string): Promise<User | null>
  /** In the order they became administrators, a new one last (`16a`). */
  listAdministrators(): Promise<Administrator[]>
  /** Writes a sign-in: the row if there is none, the name Google gave and when. */
  recordSignIn(email: string, displayName: string, when: Temporal.Instant): Promise<void>
  /** Takes the role away and keeps the user, who can still sign in and vote (`16b`). */
  removeAdministrator(actor: string, id: string): Promise<ChangeResult>
  /** Makes `email` the first administrator while there is none. Answers whether it did. */
  seedInitialAdmin(email: string, when: Temporal.Instant): Promise<boolean>
  /**
   * Deletes the users nothing keeps (`security.md` § Personal data): no session, no meeting they
   * organise or are invited to, and not the administrator role. One who signed in since
   * `signedInBefore` stays, as their session may not be written yet. Answers how many went.
   */
  sweep(signedInBefore: Temporal.Instant): Promise<number>
}

type Row = Record<string, unknown>

function toUser(row: Row): User {
  let adminSince = parseStamp(row['admin_since'])
  return {
    adminSince,
    displayName: typeof row['display_name'] === 'string' ? row['display_name'] : null,
    email: String(row['email']),
    id: String(row['id']),
    isAdmin: adminSince !== null,
    lastSignedInAt: parseStamp(row['last_signed_in_at']),
  }
}

function isAdministratorRow(user: User): user is Administrator {
  return user.adminSince !== null
}

export const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })
export const DONE: ChangeResult = { ok: true }

/** Whether `email` is an administrator, read inside the caller's transaction. */
export async function isAdministrator(database: Database, email: string): Promise<boolean> {
  let result = await database.exec(
    sql`SELECT 1 FROM users WHERE email = ${email} AND admin_since IS NOT NULL`,
  )
  return (result.rows?.length ?? 0) > 0
}

async function administratorCount(database: Database): Promise<number> {
  let result = await database.exec(
    sql`SELECT COUNT(*) AS n FROM users WHERE admin_since IS NOT NULL`,
  )
  return Number(result.rows?.[0]?.['n'] ?? 0)
}

export function createUserStore(database: Database): UserStore {
  return {
    addAdministrator(actor, email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAdministrator(db, actor))) return REFUSED('not-admin')

          let existing = await db.exec(sql`SELECT admin_since FROM users WHERE email = ${email}`)
          let row = existing.rows?.[0]
          if (row !== undefined && row['admin_since'] !== null) return REFUSED('duplicate')

          await db.exec(
            row === undefined
              ? sql`INSERT INTO users (id, email, admin_since, added_at)
                  VALUES (${newRowId()}, ${email}, ${stamp(when)}, ${stamp(when)})`
              : sql`UPDATE users SET admin_since = ${stamp(when)} WHERE email = ${email}`,
          )
          return DONE
        }),
      )
    },

    async find(email) {
      let result = await database.exec(sql`SELECT * FROM users WHERE email = ${email}`)
      let row = result.rows?.[0]
      return row === undefined ? null : toUser(row)
    },

    async listAdministrators() {
      let result = await database.exec(
        sql`SELECT * FROM users WHERE admin_since IS NOT NULL ORDER BY admin_since, rowid`,
      )
      return (result.rows ?? []).map(toUser).filter(isAdministratorRow)
    },

    async recordSignIn(email, displayName, when) {
      await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO users (id, email, display_name, added_at, last_signed_in_at)
            VALUES (${newRowId()}, ${email}, ${displayName}, ${stamp(when)}, ${stamp(when)})
            ON CONFLICT (email) DO UPDATE SET
              display_name = excluded.display_name,
              last_signed_in_at = excluded.last_signed_in_at`,
        ),
      )
    },

    removeAdministrator(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAdministrator(db, actor))) return REFUSED('not-admin')

          let found = await db.exec(
            sql`SELECT * FROM users WHERE id = ${id} AND admin_since IS NOT NULL`,
          )
          let row = found.rows?.[0]
          if (row === undefined) return REFUSED('not-found')
          if (toUser(row).email === actor) return REFUSED('self')
          if ((await administratorCount(db)) <= 1) return REFUSED('last-admin')

          await db.exec(sql`UPDATE users SET admin_since = NULL WHERE id = ${id}`)
          return DONE
        }),
      )
    },

    seedInitialAdmin(email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if ((await administratorCount(db)) > 0) return false

          await db.exec(
            sql`INSERT INTO users (id, email, admin_since, added_at)
              VALUES (${newRowId()}, ${email}, ${stamp(when)}, ${stamp(when)})
              ON CONFLICT (email) DO UPDATE SET admin_since = excluded.admin_since`,
          )
          return true
        }),
      )
    },

    sweep(signedInBefore) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM users
            WHERE admin_since IS NULL
              AND COALESCE(last_signed_in_at, added_at) < ${stamp(signedInBefore)}
              AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = users.email)
              AND NOT EXISTS (SELECT 1 FROM meetings WHERE organiser_email = users.email)
              AND NOT EXISTS (SELECT 1 FROM invitees WHERE email = users.email)`,
        )
        return result.affectedRows ?? 0
      })
    },
  }
}
