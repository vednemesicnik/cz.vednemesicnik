import type { Database } from 'remix/data-table'
import { getTableName, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { recordSettingsChangesOf } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import {
  createListedGroupStore,
  type ListedGroup,
} from '@vednemesicnik/server-kit/sign-in/listed-groups.server.ts'

import {
  ACCESS_ACCOUNT_FIELD,
  ACCESS_GROUP_FIELD,
  ADMINISTRATOR_FIELD,
} from '../domain/settings-fields.ts'
import { stamp } from '../domain/time.ts'
import { accessAccounts, accessGroups, sessions } from './schema.generated.ts'

/**
 * The access list: named accounts and Google groups, in the app's database.
 *
 * The rules that keep the list usable hold **here**, not only in the screen that hides the
 * buttons: only an administrator changes the list, nobody removes or demotes themselves, and
 * the last administrator stays. Each write checks the one asking first, inside the same
 * transaction as the change, so a role taken away a moment earlier is already seen. The change is
 * recorded there too, under whoever made it.
 */

export type AccessAccount = {
  addedAt: Temporal.Instant
  /** The name of the latest sign-in, from `people`; `null` for one who has not signed in. */
  displayName: string | null
  email: string
  id: string
  isAdmin: boolean
}

export type AccessGroup = ListedGroup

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
  /** Ends every session of the account in the same transaction. */
  removeAccount(actor: string, id: string, when: Temporal.Instant): Promise<ChangeResult>
  removeGroup(actor: string, id: string): Promise<ChangeResult>
  /** Adds the first administrator when the list has no named account. Answers whether it did. */
  seedInitialAdmin(email: string, when: Temporal.Instant): Promise<boolean>
  setAdmin(
    actor: string,
    id: string,
    isAdmin: boolean,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
}

/** Reads a row of `access_accounts` joined with its person's name as `person_name`. */
function toAccount(joined: Record<string, unknown>): AccessAccount {
  let row = readRow(getTableName(accessAccounts), joined)
  return {
    addedAt: row.stamp('added_at'),
    displayName: row.optionalText('person_name') || null,
    email: row.text('email'),
    id: row.text('id'),
    isAdmin: row.bool('is_admin'),
  }
}

const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })
const DONE: ChangeResult = { ok: true }

/** Whether that address administers the app now, for a change's own transaction. */
export async function isAdministrator(transaction: Database, email: string): Promise<boolean> {
  let account = await transaction.findOne(accessAccounts, { where: { email } })
  return account?.is_admin === true
}

function administratorCount(transaction: Database): Promise<number> {
  return transaction.count(accessAccounts, { where: { is_admin: true } })
}

export function createAccessDirectory(database: Database): AccessDirectory {
  let groups = createListedGroupStore(database, {
    changeField: ACCESS_GROUP_FIELD,
    isAdministrator,
    table: getTableName(accessGroups),
  })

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
          await recordSettingsChangesOf(transaction, {
            actor,
            at: when,
            changes: [{ field: ACCESS_ACCOUNT_FIELD, newValue: email, oldValue: null }],
          })
          return DONE
        }),
      )
    },

    addGroup: groups.add,

    async findAccount(email) {
      let result = await database.exec(
        sql`SELECT access_accounts.*, people.display_name AS person_name
          FROM access_accounts LEFT JOIN people ON people.email = access_accounts.email
          WHERE access_accounts.email = ${email}`,
      )
      let row = result.rows?.[0]
      return row === undefined ? null : toAccount(row)
    },

    /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
    async listAccounts() {
      let result = await database.exec(
        sql`SELECT access_accounts.*, people.display_name AS person_name
          FROM access_accounts LEFT JOIN people ON people.email = access_accounts.email
          ORDER BY access_accounts.added_at, access_accounts.rowid`,
      )
      return (result.rows ?? []).map(toAccount)
    },

    listGroups: groups.list,

    recordGroupName: groups.recordName,

    async removeAccount(actor, id, when) {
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
          await recordSettingsChangesOf(transaction, {
            actor,
            at: when,
            changes: [
              { field: ACCESS_ACCOUNT_FIELD, newValue: null, oldValue: target.email },
              /* The account takes its role along, and the record says when somebody lost it. */
              {
                field: ADMINISTRATOR_FIELD,
                newValue: null,
                oldValue: target.is_admin ? target.email : null,
              },
            ],
          })
          return DONE
        }),
      )
    },

    removeGroup: groups.remove,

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

    async setAdmin(actor, id, makeAdmin, when) {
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
          await recordSettingsChangesOf(transaction, {
            actor,
            at: when,
            changes: [
              {
                field: ADMINISTRATOR_FIELD,
                newValue: makeAdmin ? target.email : null,
                oldValue: target.is_admin ? target.email : null,
              },
            ],
          })
          return DONE
        }),
      )
    },
  }
}
