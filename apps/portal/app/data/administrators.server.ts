import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'
import { administrators } from './schema.generated.ts'

/**
 * The administrators of Settings (`20a`), named accounts on the domain.
 *
 * The rules that keep Settings usable hold **here**, not only in the screen that hides the
 * buttons: only an administrator changes who administers, nobody removes themselves, and the last
 * administrator stays. Each change checks the one asking first, inside the same transaction as the
 * change, so a role taken away a moment earlier is already seen.
 */
export type Administrator = {
  addedAt: Temporal.Instant
  /** Who added them; `null` for the first, from `INITIAL_ADMIN_EMAIL`. */
  addedBy: string | null
  /** The name of who added them, as Google last gave it, or `null`. */
  addedByName: string | null
  /** The name Google gave at the latest sign-in; `null` for one who has not signed in. */
  displayName: string | null
  email: string
  id: string
}

export type AdministratorStore = {
  /** Makes an account on the domain an administrator. */
  add(actor: string, email: string, when: Temporal.Instant): Promise<ChangeResult>
  /** Whether `email` administers, read on every request. */
  isAdministrator(email: string): Promise<boolean>
  /** In the order they were added, a new one last (`20a`). */
  list(): Promise<Administrator[]>
  remove(actor: string, id: string): Promise<ChangeResult>
  /** Makes `email` the first administrator while there is none. Answers whether it did. */
  seedFirst(email: string, when: Temporal.Instant): Promise<boolean>
}

/** Whether `email` administers, read inside the caller's transaction. */
export function administers(database: Database, email: string): Promise<boolean> {
  return database.query(administrators).where({ email }).exists()
}

/* A row of the join in `list()`, which no table describes. */
function toAdministrator(joined: Record<string, unknown>): Administrator {
  let row = readRow('administrators', joined)
  return {
    addedAt: row.stamp('added_at'),
    addedBy: row.optionalText('added_by'),
    addedByName: row.optionalText('added_by_name') || null,
    displayName: row.optionalText('display_name') || null,
    email: row.text('email'),
    id: row.text('id'),
  }
}

export function createAdministratorStore(database: Database): AdministratorStore {
  return {
    add(actor, email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')
          if (await administers(transaction, email)) return REFUSED('duplicate')

          await transaction.create(administrators, {
            added_at: stamp(when),
            added_by: actor,
            email,
            id: newRowId(),
          })
          return DONE
        }),
      )
    },

    isAdministrator(email) {
      return administers(database, email)
    },

    async list() {
      /* In SQL, because the builder joins a table once and `people` is here twice. */
      let result = await database.exec(
        sql`SELECT administrators.*, person.display_name, adder.display_name AS added_by_name
          FROM administrators
          LEFT JOIN people AS person ON person.email = administrators.email
          LEFT JOIN people AS adder ON adder.email = administrators.added_by
          ORDER BY administrators.added_at, administrators.rowid`,
      )
      return (result.rows ?? []).map(toAdministrator)
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')

          let administrator = await transaction.find(administrators, id)
          if (administrator === null) return REFUSED('not-found')
          if (administrator.email === actor) return REFUSED('self')
          if ((await transaction.count(administrators)) <= 1) return REFUSED('last-admin')

          await transaction.delete(administrators, id)
          return DONE
        }),
      )
    },

    seedFirst(email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if ((await transaction.count(administrators)) > 0) return false

          await transaction.create(administrators, {
            added_at: stamp(when),
            added_by: null,
            email,
            id: newRowId(),
          })
          return true
        }),
      )
    },
  }
}
