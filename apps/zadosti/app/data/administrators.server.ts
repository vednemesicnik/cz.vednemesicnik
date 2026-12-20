import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { normalizeEmail } from '../domain/email.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The administrators `ADMIN_EMAIL` has named, listed at every start: the address it names now has
 * the row without `removed_at`, and an address it replaced keeps its row with `removed_at`, its
 * sessions deleted. Who may do what is the access rule's (`app/auth/access.server.ts`), which reads
 * `ADMIN_EMAIL` itself.
 */

export type AdministratorStore = {
  /**
   * Makes the list match `email` in one transaction: every other listed address is marked
   * removed and its sessions are deleted, and `email` is listed unless it already is. An empty
   * `email` lists nobody.
   */
  reconcile(email: string, when: Temporal.Instant): Promise<void>
}

export function createAdministratorStore(database: Database): AdministratorStore {
  return {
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
