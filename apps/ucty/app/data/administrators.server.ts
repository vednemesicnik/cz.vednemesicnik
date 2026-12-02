import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { normalizeEmail } from '../domain/email.ts'
import { parseStamp, stamp } from '../domain/time.ts'

/**
 * The administrators of Účty: named accounts, read on every request, so a removal counts from
 * the very next one (`20f`). Adding and removing are #1189; here the list is read, the first
 * administrator comes from `INITIAL_ADMIN_EMAIL`, and a sign-in records the name Google gave.
 */

export type Administrator = {
  addedAt: Temporal.Instant
  /** Who added them, by name when they signed in once, else by address; `null` for the first. */
  addedBy: string | null
  displayName: string | null
  email: string
  id: number
}

export type AdministratorStore = {
  /** The listed administrator with this address, or `null`. */
  find(email: string): Promise<Administrator | null>
  /** Every listed administrator, in the order they were added. */
  list(): Promise<Administrator[]>
  /** Keeps the name Google gives at each sign-in. */
  recordSignIn(email: string, displayName: string | null): Promise<void>
  /** Adds the first administrator when nobody is listed. Answers whether it did. */
  seedInitial(email: string, when: Temporal.Instant): Promise<boolean>
}

type Row = Record<string, unknown>

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function toAdministrator(row: Row): Administrator {
  return {
    addedAt: parseStamp(row['added_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    addedBy: text(row['added_by_name']) ?? text(row['added_by']),
    displayName: text(row['display_name']),
    email: String(row['email']),
    id: Number(row['id']),
  }
}

/* Who added each one, by the name Google last gave them, removed since or not. */
const SELECT = sql`
  SELECT a.id, a.email, a.display_name, a.added_by, a.added_at,
    (SELECT b.display_name FROM administrators b
     WHERE b.email = a.added_by AND b.display_name IS NOT NULL
     ORDER BY b.id DESC LIMIT 1) AS added_by_name
  FROM administrators a
  WHERE a.removed_at IS NULL`

export function createAdministratorStore(database: Database): AdministratorStore {
  return {
    async find(email) {
      let result = await database.exec(
        sql`${SELECT} AND a.email = ${normalizeEmail(email)} LIMIT 1`,
      )
      let row = result.rows?.[0]
      return row === undefined ? null : toAdministrator(row)
    },

    async list() {
      let result = await database.exec(sql`${SELECT} ORDER BY a.added_at, a.id`)
      return (result.rows ?? []).map(toAdministrator)
    },

    async recordSignIn(email, displayName) {
      if (displayName === null) return
      await database.exec(
        sql`UPDATE administrators SET display_name = ${displayName}
            WHERE email = ${normalizeEmail(email)} AND removed_at IS NULL`,
      )
    },

    async seedInitial(email, when) {
      let address = normalizeEmail(email)
      if (address === '') return false
      let result = await database.exec(
        sql`INSERT INTO administrators (email, added_at)
            SELECT ${address}, ${stamp(when)}
            WHERE NOT EXISTS (SELECT 1 FROM administrators WHERE removed_at IS NULL)`,
      )
      return (result.affectedRows ?? 0) > 0
    },
  }
}
