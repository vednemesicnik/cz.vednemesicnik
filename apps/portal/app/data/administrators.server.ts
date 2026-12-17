import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { parseStamp, stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'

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
export async function administers(database: Database, email: string): Promise<boolean> {
  let result = await database.exec(sql`SELECT 1 FROM administrators WHERE email = ${email}`)
  return (result.rows?.length ?? 0) > 0
}

async function administratorCount(database: Database): Promise<number> {
  let result = await database.exec(sql`SELECT COUNT(*) AS n FROM administrators`)
  return Number(result.rows?.[0]?.['n'] ?? 0)
}

function nameOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function toAdministrator(row: Record<string, unknown>): Administrator {
  let addedBy = row['added_by']
  return {
    addedAt: parseStamp(row['added_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    addedBy: typeof addedBy === 'string' ? addedBy : null,
    addedByName: nameOf(row['added_by_name']),
    displayName: nameOf(row['display_name']),
    email: String(row['email']),
    id: String(row['id']),
  }
}

export function createAdministratorStore(database: Database): AdministratorStore {
  return {
    add(actor, email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await administers(db, actor))) return REFUSED('not-admin')
          if (await administers(db, email)) return REFUSED('duplicate')

          await db.exec(
            sql`INSERT INTO administrators (id, email, added_by, added_at)
              VALUES (${newRowId()}, ${email}, ${actor}, ${stamp(when)})`,
          )
          return DONE
        }),
      )
    },

    isAdministrator(email) {
      return administers(database, email)
    },

    async list() {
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
        database.transaction(async (db) => {
          if (!(await administers(db, actor))) return REFUSED('not-admin')

          let found = await db.exec(sql`SELECT email FROM administrators WHERE id = ${id}`)
          let row = found.rows?.[0]
          if (row === undefined) return REFUSED('not-found')
          if (String(row['email']) === actor) return REFUSED('self')
          if ((await administratorCount(db)) <= 1) return REFUSED('last-admin')

          await db.exec(sql`DELETE FROM administrators WHERE id = ${id}`)
          return DONE
        }),
      )
    },

    seedFirst(email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if ((await administratorCount(db)) > 0) return false

          await db.exec(
            sql`INSERT INTO administrators (id, email, added_by, added_at)
              VALUES (${newRowId()}, ${email}, NULL, ${stamp(when)})`,
          )
          return true
        }),
      )
    },
  }
}
