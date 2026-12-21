import type { Database } from 'remix/data-table'
import { and, eq, notNull, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { users, type UsersRow } from './schema.generated.ts'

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

function toUser(row: UsersRow): User {
  return {
    adminSince: row.admin_since === null ? null : Temporal.Instant.from(row.admin_since),
    displayName: row.display_name,
    email: row.email,
    id: row.id,
    isAdmin: row.admin_since !== null,
    lastSignedInAt:
      row.last_signed_in_at === null ? null : Temporal.Instant.from(row.last_signed_in_at),
  }
}

function isAdministratorRow(user: User): user is Administrator {
  return user.adminSince !== null
}

export const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })
export const DONE: ChangeResult = { ok: true }

/** Whether `email` is an administrator, read inside the caller's transaction. */
export async function isAdministrator(database: Database, email: string): Promise<boolean> {
  let user = await database.findOne(users, { where: { email } })
  return user !== null && user.admin_since !== null
}

function administratorCount(database: Database): Promise<number> {
  return database.count(users, { where: notNull(users.admin_since) })
}

export function createUserStore(database: Database): UserStore {
  return {
    addAdministrator(actor, email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          let existing = await transaction.findOne(users, { where: { email } })
          if (existing === null) {
            await transaction.create(users, {
              added_at: stamp(when),
              admin_since: stamp(when),
              email,
              id: newRowId(),
            })
            return DONE
          }
          if (existing.admin_since !== null) return REFUSED('duplicate')

          await transaction.update(users, existing.id, { admin_since: stamp(when) })
          return DONE
        }),
      )
    },

    async find(email) {
      let row = await database.findOne(users, { where: { email } })
      return row === null ? null : toUser(row)
    },

    async listAdministrators() {
      /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
      let result = await database.exec(
        sql`SELECT * FROM users WHERE admin_since IS NOT NULL ORDER BY admin_since, rowid`,
      )
      return readTableRows(users, result).map(toUser).filter(isAdministratorRow)
    },

    async recordSignIn(email, displayName, when) {
      await oneAtATime(database, () =>
        database.query(users).upsert(
          {
            added_at: stamp(when),
            display_name: displayName,
            email,
            id: newRowId(),
            last_signed_in_at: stamp(when),
          },
          {
            conflictTarget: ['email'],
            update: { display_name: displayName, last_signed_in_at: stamp(when) },
          },
        ),
      )
    },

    removeAdministrator(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          let found = await transaction.findOne(users, {
            where: and(eq(users.id, id), notNull(users.admin_since)),
          })
          if (found === null) return REFUSED('not-found')
          if (found.email === actor) return REFUSED('self')
          if ((await administratorCount(transaction)) <= 1) return REFUSED('last-admin')

          await transaction.update(users, id, { admin_since: null })
          return DONE
        }),
      )
    },

    seedInitialAdmin(email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if ((await administratorCount(transaction)) > 0) return false

          await transaction.query(users).upsert(
            {
              added_at: stamp(when),
              admin_since: stamp(when),
              email,
              id: newRowId(),
            },
            { conflictTarget: ['email'], update: { admin_since: stamp(when) } },
          )
          return true
        }),
      )
    },

    sweep(signedInBefore) {
      return oneAtATime(database, async () => {
        /* In SQL, because the builder has no `NOT EXISTS` and no `COALESCE`. */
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
