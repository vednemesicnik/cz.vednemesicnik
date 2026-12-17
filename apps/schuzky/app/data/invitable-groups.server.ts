import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { parseStamp, stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, isAdministrator, REFUSED } from './users.server.ts'

/**
 * The Google groups a meeting may invite (`16a`, `security.md` § Directory): the invitee search
 * shows no other group and a meeting saves no other. The code holds none; only an administrator
 * changes the list, checked inside the same transaction as the change. A meeting keeps the people
 * a group brought, so taking the group off the list changes no earlier invitation.
 */

export type InvitableGroup = {
  addedAt: Temporal.Instant
  email: string
  id: string
  /** The group's name in Google Workspace, as the directory last gave it. */
  name: string | null
}

export type InvitableGroupStore = {
  add(
    actor: string,
    email: string,
    name: string | null,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
  /** The listed addresses, lower-cased. */
  emails(): Promise<Set<string>>
  /** In the order they were added. */
  list(): Promise<InvitableGroup[]>
  /** Keeps a listed group's name up to date with the directory; a group not listed is left alone. */
  recordName(email: string, name: string): Promise<void>
  remove(actor: string, id: string): Promise<ChangeResult>
  /** Lists a group nobody picked, for the suite and the fake app; one already there stays as it is. */
  seed(email: string, name: string | null, when: Temporal.Instant): Promise<void>
}

function toGroup(row: Record<string, unknown>): InvitableGroup {
  return {
    addedAt: parseStamp(row['added_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    email: String(row['email']),
    id: String(row['id']),
    name: typeof row['name'] === 'string' ? row['name'] : null,
  }
}

export function createInvitableGroupStore(database: Database): InvitableGroupStore {
  return {
    add(actor, email, name, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAdministrator(db, actor))) return REFUSED('not-admin')

          let existing = await db.exec(sql`SELECT 1 FROM invitable_groups WHERE email = ${email}`)
          if ((existing.rows?.length ?? 0) > 0) return REFUSED('duplicate')

          await db.exec(
            sql`INSERT INTO invitable_groups (id, email, name, added_at)
              VALUES (${newRowId()}, ${email}, ${name}, ${stamp(when)})`,
          )
          return DONE
        }),
      )
    },

    async emails() {
      let result = await database.exec(sql`SELECT email FROM invitable_groups`)
      return new Set((result.rows ?? []).map((row) => String(row['email'])))
    },

    async list() {
      let result = await database.exec(sql`SELECT * FROM invitable_groups ORDER BY added_at, rowid`)
      return (result.rows ?? []).map(toGroup)
    },

    async recordName(email, name) {
      // `IS NOT` writes nothing when the name is unchanged, which is nearly every answer.
      await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE invitable_groups SET name = ${name} WHERE email = ${email} AND name IS NOT ${name}`,
        ),
      )
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAdministrator(db, actor))) return REFUSED('not-admin')

          let result = await db.exec(sql`DELETE FROM invitable_groups WHERE id = ${id}`)
          return (result.affectedRows ?? 0) > 0 ? DONE : REFUSED('not-found')
        }),
      )
    },

    async seed(email, name, when) {
      await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO invitable_groups (id, email, name, added_at)
            VALUES (${newRowId()}, ${email}, ${name}, ${stamp(when)})
            ON CONFLICT (email) DO NOTHING`,
        ),
      )
    },
  }
}
