import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from '../database.server.ts'
import { type Environment, isProduction } from '../environment.ts'
import { newRowId } from '../row-id.server.ts'
import { readRow } from '../row-reader.server.ts'
import { recordSettingsChangesOf } from '../settings-changes/settings-changes.server.ts'
import { stamp } from '../stamp.ts'
import { initialDomainAdminEmail } from './environment.ts'

/**
 * The administrators of an app's Settings, named accounts on the domain, in its `administrators`
 * table, whose names come from its `people`:
 *
 * ```sql
 * CREATE TABLE administrators (
 *   id TEXT PRIMARY KEY NOT NULL,
 *   email TEXT NOT NULL UNIQUE,
 *   added_by TEXT,
 *   added_at TEXT NOT NULL
 * ) STRICT;
 * -- and of `people` its `email` and `display_name`
 * ```
 *
 * By address and not by a person's row, since an administrator is named before they first sign in.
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

/** Why the administrators did not change. */
export type AdministratorRefusal = 'duplicate' | 'last-admin' | 'not-admin' | 'not-found' | 'self'

export type AdministratorChange = { ok: false; reason: AdministratorRefusal } | { ok: true }

export type AdministratorStore = {
  /** Makes an account on the domain an administrator. */
  add(actor: string, email: string, when: Temporal.Instant): Promise<AdministratorChange>
  /** Whether `email` administers, read on every request. */
  isAdministrator(email: string): Promise<boolean>
  /** In the order they were added, a new one last. */
  list(): Promise<Administrator[]>
  remove(actor: string, id: string): Promise<AdministratorChange>
  /** Makes `email` the first administrator while there is none. Answers whether it did. */
  seedFirst(email: string, when: Temporal.Instant): Promise<boolean>
}

export type AdministratorOptions = {
  /**
   * The field that whoever is added or removed is recorded under in `settings_changes`. Left out by
   * an app that keeps no record of its Settings.
   */
  changeField?: string
}

const DONE: AdministratorChange = { ok: true }

function refused(reason: AdministratorRefusal): AdministratorChange {
  return { ok: false, reason }
}

/** Whether `email` administers, read inside the caller's transaction. */
export async function administers(database: Database, email: string): Promise<boolean> {
  let result = await database.exec(sql`SELECT 1 FROM administrators WHERE email = ${email}`)
  return (result.rows ?? []).length > 0
}

async function countOf(database: Database): Promise<number> {
  let result = await database.exec(sql`SELECT COUNT(*) AS administrators FROM administrators`)
  return readRow('administrators', result.rows![0]!).integer('administrators')
}

async function insert(
  database: Database,
  { addedBy, email, when }: { addedBy: string | null; email: string; when: Temporal.Instant },
): Promise<void> {
  await database.exec(
    sql`INSERT INTO administrators (id, email, added_by, added_at)
      VALUES (${newRowId()}, ${email}, ${addedBy}, ${stamp(when)})`,
  )
}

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

export function createAdministratorStore(
  database: Database,
  { changeField }: AdministratorOptions = {},
): AdministratorStore {
  async function record(
    transaction: Database,
    actor: string,
    at: Temporal.Instant,
    values: { newValue: string | null; oldValue: string | null },
  ): Promise<void> {
    if (changeField === undefined) return
    await recordSettingsChangesOf(transaction, {
      actor,
      at,
      changes: [{ field: changeField, ...values }],
    })
  }

  return {
    add(actor, email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return refused('not-admin')
          if (await administers(transaction, email)) return refused('duplicate')

          await insert(transaction, { addedBy: actor, email, when })
          await record(transaction, actor, when, { newValue: email, oldValue: null })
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
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return refused('not-admin')

          let found = await transaction.exec(sql`SELECT email FROM administrators WHERE id = ${id}`)
          let administrator = found.rows?.[0]
          if (administrator === undefined) return refused('not-found')
          let email = readRow('administrators', administrator).text('email')
          if (email === actor) return refused('self')
          if ((await countOf(transaction)) <= 1) return refused('last-admin')

          await transaction.exec(sql`DELETE FROM administrators WHERE id = ${id}`)
          await record(transaction, actor, Temporal.Now.instant(), {
            newValue: null,
            oldValue: email,
          })
          return DONE
        }),
      )
    },

    seedFirst(email, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if ((await countOf(transaction)) > 0) return false

          await insert(transaction, { addedBy: null, email, when })
          return true
        }),
      )
    },
  }
}

/**
 * The first administrator, from `INITIAL_ADMIN_EMAIL` while the app has none, at its start. In
 * production an app with neither refuses to start: nobody could ever open Settings to name one.
 */
export async function seedInitialAdministrator(
  database: Database,
  environment: Environment,
  when: Temporal.Instant,
): Promise<void> {
  let administrators = createAdministratorStore(database)
  let email = initialDomainAdminEmail(environment)
  if (email !== '') {
    await administrators.seedFirst(email, when)
    return
  }
  if (isProduction(environment) && (await countOf(database)) === 0) {
    throw new Error('Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL.')
  }
}
