import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { normalizeEmail } from '../domain/email.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The administrator of Žádosti: the one account `ADMIN_EMAIL` names (product decision 1), listed
 * at every start and read on every request, so an account the variable replaced is out from the
 * very next one. A replaced administrator keeps the row with `removed_at`, because a decision on
 * a request names who made it.
 */

export type Administrator = {
  displayName: string | null
  email: string
  id: string
}

export type AdministratorStore = {
  /** The listed administrator with this address, or `null`. */
  find(email: string): Promise<Administrator | null>
  /** Keeps the name Google gives at each sign-in. */
  recordSignIn(email: string, displayName: string | null): Promise<void>
  /**
   * Makes the list match `email` in one transaction: every other listed address is marked
   * removed and its sessions are deleted, and `email` is listed unless it already is. An empty
   * `email` lists nobody.
   */
  reconcile(email: string, when: Temporal.Instant): Promise<void>
}

type Row = Record<string, unknown>

function toAdministrator(row: Row): Administrator {
  let displayName = row['display_name']
  return {
    displayName: typeof displayName === 'string' && displayName !== '' ? displayName : null,
    email: String(row['email']),
    id: String(row['id']),
  }
}

export function createAdministratorStore(database: Database): AdministratorStore {
  return {
    async find(email) {
      let result = await database.exec(
        sql`SELECT id, email, display_name FROM administrators
            WHERE removed_at IS NULL AND email = ${normalizeEmail(email)} LIMIT 1`,
      )
      let row = result.rows?.[0]
      return row === undefined ? null : toAdministrator(row)
    },

    async recordSignIn(email, displayName) {
      if (displayName === null) return
      await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE administrators SET display_name = ${displayName}
              WHERE email = ${normalizeEmail(email)} AND removed_at IS NULL`,
        ),
      )
    },

    async reconcile(email, when) {
      let address = normalizeEmail(email)
      await oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let listed = await transaction.exec(
            sql`SELECT email FROM administrators WHERE removed_at IS NULL`,
          )
          let isListed = false
          for (let row of listed.rows ?? []) {
            let other = String(row['email'])
            if (other === address) {
              isListed = true
              continue
            }
            await transaction.exec(
              sql`UPDATE administrators SET removed_at = ${stamp(when)}
                WHERE email = ${other} AND removed_at IS NULL`,
            )
            await transaction.exec(sql`DELETE FROM sessions WHERE email = ${other}`)
          }
          if (address !== '' && !isListed) {
            await transaction.exec(
              sql`INSERT INTO administrators (id, email, added_at)
                VALUES (${newRowId()}, ${address}, ${stamp(when)})`,
            )
          }
        }),
      )
    },
  }
}
