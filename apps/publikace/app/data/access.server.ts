import type { Database } from 'remix/data-table'
import { and, eq, isNull, ne, or, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { optionalInstant, stamp } from '../domain/time.ts'
import {
  accessAccounts,
  type AccessAccountsRow,
  accessGroups,
  type AccessGroupsRow,
  sessions,
} from './schema.generated.ts'

/**
 * The access list: named accounts and Google groups, in the app's database.
 *
 * The rules that keep the list usable hold **here**, not only in the screen that hides the
 * buttons: only an administrator changes the list, nobody removes or demotes themselves, and
 * the last administrator stays. Each write checks the one asking first, inside the same
 * transaction as the change, so a role taken away a moment earlier is already seen.
 */

export type AccessAccount = {
  addedAt: Temporal.Instant
  displayName: string | null
  email: string
  id: string
  isAdmin: boolean
  lastSignedInAt: Temporal.Instant | null
}

export type AccessGroup = {
  addedAt: Temporal.Instant
  email: string
  id: string
  /** The group's name in Google Workspace, as the membership service last gave it. */
  name: string | null
}

/** Why a change was not made. `not-admin` is the one the screen explains (`14b`). */
export type RefusedChange = 'duplicate' | 'last-admin' | 'not-admin' | 'not-found' | 'self'

export type ChangeResult = { ok: false; reason: RefusedChange } | { ok: true }

export type AccessDirectory = {
  addAccount(actor: string, email: string, when: Temporal.Instant): Promise<ChangeResult>
  addGroup(
    actor: string,
    email: string,
    name: string | null,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
  findAccount(email: string): Promise<AccessAccount | null>
  listAccounts(): Promise<AccessAccount[]>
  listGroups(): Promise<AccessGroup[]>
  /**
   * Keeps a listed group's name up to date with the membership service. Only a name replaces
   * a name: an answer without one never erases it, and a group not in the list is left alone.
   */
  recordGroupName(email: string, name: string): Promise<void>
  /** Records a sign-in of a named account; does nothing for a member of a group. */
  recordSignIn(email: string, displayName: string, when: Temporal.Instant): Promise<void>
  /** Ends every session of the account in the same transaction. */
  removeAccount(actor: string, id: string): Promise<ChangeResult>
  removeGroup(actor: string, id: string): Promise<ChangeResult>
  /** Adds the first administrator when the list has no named account. Answers whether it did. */
  seedInitialAdmin(email: string, when: Temporal.Instant): Promise<boolean>
  setAdmin(actor: string, id: string, isAdmin: boolean): Promise<ChangeResult>
}

function toAccount(row: AccessAccountsRow): AccessAccount {
  return {
    addedAt: Temporal.Instant.from(row.added_at),
    displayName: row.display_name,
    email: row.email,
    id: row.id,
    isAdmin: row.is_admin,
    lastSignedInAt: optionalInstant(row.last_signed_in_at),
  }
}

function toGroup(row: AccessGroupsRow): AccessGroup {
  return {
    addedAt: Temporal.Instant.from(row.added_at),
    email: row.email,
    id: row.id,
    name: row.name,
  }
}

const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })
const DONE: ChangeResult = { ok: true }

async function isAdministrator(transaction: Database, email: string): Promise<boolean> {
  let account = await transaction.findOne(accessAccounts, { where: { email } })
  return account?.is_admin === true
}

function administratorCount(transaction: Database): Promise<number> {
  return transaction.count(accessAccounts, { where: { is_admin: true } })
}

export function createAccessDirectory(database: Database): AccessDirectory {
  return {
    async addAccount(actor, email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          let existing = await transaction.findOne(accessAccounts, { where: { email } })
          if (existing !== null) return REFUSED('duplicate')

          await transaction.create(accessAccounts, {
            added_at: stamp(when),
            email,
            id: newRowId(),
          })
          return DONE
        }),
      )
    },

    async addGroup(actor, email, name, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          let existing = await transaction.findOne(accessGroups, { where: { email } })
          if (existing !== null) return REFUSED('duplicate')

          await transaction.create(accessGroups, {
            added_at: stamp(when),
            email,
            id: newRowId(),
            name,
          })
          return DONE
        }),
      )
    },

    async findAccount(email) {
      let row = await database.findOne(accessAccounts, { where: { email } })
      return row === null ? null : toAccount(row)
    },

    /* The lists are in SQL, because the builder has no `rowid`, which tells two of one moment apart. */
    async listAccounts() {
      let result = await database.exec(sql`SELECT * FROM access_accounts ORDER BY added_at, rowid`)
      return readTableRows(accessAccounts, result).map(toAccount)
    },

    async listGroups() {
      let result = await database.exec(sql`SELECT * FROM access_groups ORDER BY added_at, rowid`)
      return readTableRows(accessGroups, result).map(toGroup)
    },

    async recordGroupName(email, name) {
      // Writes nothing when the name is unchanged, which is nearly every answer.
      await oneAtATime(database, () =>
        database.updateMany(
          accessGroups,
          { name },
          {
            where: and(
              eq(accessGroups.email, email),
              or(isNull(accessGroups.name), ne(accessGroups.name, name)),
            ),
          },
        ),
      )
    },

    async recordSignIn(email, displayName, when) {
      await oneAtATime(database, () =>
        database.updateMany(
          accessAccounts,
          { display_name: displayName, last_signed_in_at: stamp(when) },
          { where: { email } },
        ),
      )
    },

    async removeAccount(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          let target = await transaction.find(accessAccounts, id)
          if (target === null) return REFUSED('not-found')
          if (target.email === actor) return REFUSED('self')
          if (target.is_admin && (await administratorCount(transaction)) <= 1) {
            return REFUSED('last-admin')
          }

          await transaction.delete(accessAccounts, id)
          // `14b` promises the account is signed out of every device at once.
          await transaction.deleteMany(sessions, { where: { email: target.email } })
          return DONE
        }),
      )
    },

    async removeGroup(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          return (await transaction.delete(accessGroups, id)) ? DONE : REFUSED('not-found')
        }),
      )
    },

    async seedInitialAdmin(email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if ((await transaction.count(accessAccounts)) > 0) return false

          await transaction.create(accessAccounts, {
            added_at: stamp(when),
            email,
            id: newRowId(),
            is_admin: true,
          })
          return true
        }),
      )
    },

    async setAdmin(actor, id, makeAdmin) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')

          let target = await transaction.find(accessAccounts, id)
          if (target === null) return REFUSED('not-found')
          if (target.email === actor) return REFUSED('self')
          if (!makeAdmin && target.is_admin && (await administratorCount(transaction)) <= 1) {
            return REFUSED('last-admin')
          }

          await transaction.update(accessAccounts, id, { is_admin: makeAdmin })
          return DONE
        }),
      )
    },
  }
}
