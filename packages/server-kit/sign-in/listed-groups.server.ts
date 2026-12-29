import type { Database } from 'remix/data-table'
import { rawSql, sql } from 'remix/data-table'

import { oneAtATime } from '../database.server.ts'
import { newRowId } from '../row-id.server.ts'
import { readRow } from '../row-reader.server.ts'
import { stamp } from '../stamp.ts'

/**
 * A list of Google groups an app's administrators keep in Settings, in a table of the app's own:
 *
 * ```sql
 * CREATE TABLE access_groups (
 *   id TEXT PRIMARY KEY NOT NULL,
 *   email TEXT NOT NULL UNIQUE,
 *   name TEXT,
 *   added_at TEXT NOT NULL
 * ) STRICT;
 * ```
 *
 * What being listed lets a group do is the app's. Only an administrator changes the list, checked
 * **here**, inside the same transaction as the change, so a role taken away a moment earlier is
 * already seen.
 */
export type ListedGroup = {
  addedAt: Temporal.Instant
  email: string
  id: string
  /** The group's name in Google Workspace, as it was last given. */
  name: string | null
}

/** Why the list did not change. */
export type ListedGroupRefusal = 'duplicate' | 'not-admin' | 'not-found'

export type ListedGroupChange = { ok: false; reason: ListedGroupRefusal } | { ok: true }

export type ListedGroupStore = {
  add(
    actor: string,
    email: string,
    name: string | null,
    when: Temporal.Instant,
  ): Promise<ListedGroupChange>
  /** The listed addresses. */
  emails(): Promise<Set<string>>
  /** In the order they were added. */
  list(): Promise<ListedGroup[]>
  /**
   * Keeps a listed group's name up to date with whoever gave it. Only a name replaces a name, and a
   * group not in the list is left alone.
   */
  recordName(email: string, name: string): Promise<void>
  remove(actor: string, id: string): Promise<ListedGroupChange>
  /** Lists a group nobody picked, for a suite and a fake app; one already there stays as it is. */
  seed(email: string, name: string | null, when: Temporal.Instant): Promise<void>
}

export type ListedGroupOptions = {
  /** Whether `email` administers the app, read inside the transaction it is given. */
  isAdministrator: (transaction: Database, email: string) => Promise<boolean>
  /** The name of the app's table: code of the app, never input. */
  table: string
}

const DONE: ListedGroupChange = { ok: true }

function refused(reason: ListedGroupRefusal): ListedGroupChange {
  return { ok: false, reason }
}

export function createListedGroupStore(
  database: Database,
  { isAdministrator, table }: ListedGroupOptions,
): ListedGroupStore {
  let groups = rawSql(table)

  function toGroup(stored: Record<string, unknown>): ListedGroup {
    let row = readRow(table, stored)
    return {
      addedAt: Temporal.Instant.from(row.text('added_at')),
      email: row.text('email'),
      id: row.text('id'),
      name: row.optionalText('name'),
    }
  }

  /** Whether a row was written: an address already listed writes none. */
  async function insert(
    handle: Database,
    { email, name, when }: { email: string; name: string | null; when: Temporal.Instant },
  ): Promise<boolean> {
    let result = await handle.exec(
      sql`INSERT INTO ${groups} (id, email, name, added_at)
        VALUES (${newRowId()}, ${email}, ${name}, ${stamp(when)})
        ON CONFLICT (email) DO NOTHING`,
    )
    return result.affectedRows === 1
  }

  return {
    add(actor, email, name, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return refused('not-admin')
          return (await insert(transaction, { email, name, when })) ? DONE : refused('duplicate')
        }),
      )
    },

    async emails() {
      let result = await database.exec(sql`SELECT email FROM ${groups}`)
      return new Set((result.rows ?? []).map((row) => readRow(table, row).text('email')))
    },

    async list() {
      let result = await database.exec(sql`SELECT * FROM ${groups} ORDER BY added_at, rowid`)
      return (result.rows ?? []).map(toGroup)
    },

    async recordName(email, name) {
      /* Writes nothing when the name is unchanged, which is nearly every answer. */
      await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE ${groups} SET name = ${name} WHERE email = ${email} AND name IS NOT ${name}`,
        ),
      )
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return refused('not-admin')

          let result = await transaction.exec(sql`DELETE FROM ${groups} WHERE id = ${id}`)
          return result.affectedRows === 1 ? DONE : refused('not-found')
        }),
      )
    },

    async seed(email, name, when) {
      await oneAtATime(database, () => insert(database, { email, name, when }))
    },
  }
}
