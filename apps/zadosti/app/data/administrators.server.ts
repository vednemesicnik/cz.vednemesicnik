import type { Database } from 'remix/data-table'
import { isNull } from 'remix/data-table'

import { normalizeEmail } from '../domain/email.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { administrators, sessions } from './schema.generated.ts'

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
          let isListed = false
          for (let { email: other, id } of await transaction.findMany(administrators, {
            where: isNull(administrators.removed_at),
          })) {
            if (other === address) {
              isListed = true
              continue
            }
            await transaction.update(administrators, id, { removed_at: stamp(when) })
            await transaction.deleteMany(sessions, { where: { email: other } })
          }
          if (address !== '' && !isListed) {
            await transaction.create(administrators, {
              added_at: stamp(when),
              email: address,
              id: newRowId(),
            })
          }
        }),
      )
    },
  }
}
