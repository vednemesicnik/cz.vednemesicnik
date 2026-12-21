import type { Database } from 'remix/data-table'
import { and, eq, isNull, ne, or, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { invitableGroups, type InvitableGroupsRow } from './schema.generated.ts'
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

function toGroup(row: InvitableGroupsRow): InvitableGroup {
  return {
    addedAt: Temporal.Instant.from(row.added_at),
    email: row.email,
    id: row.id,
    name: row.name,
  }
}

export function createInvitableGroupStore(database: Database): InvitableGroupStore {
  return {
    add(actor, email, name, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')
          if ((await transaction.findOne(invitableGroups, { where: { email } })) !== null) {
            return REFUSED('duplicate')
          }

          await transaction.create(invitableGroups, {
            added_at: stamp(when),
            email,
            id: newRowId(),
            name,
          })
          return DONE
        }),
      )
    },

    async emails() {
      let rows = await database.findMany(invitableGroups)
      return new Set(rows.map((row) => row.email))
    },

    async list() {
      /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
      let result = await database.exec(sql`SELECT * FROM invitable_groups ORDER BY added_at, rowid`)
      return readTableRows(invitableGroups, result).map(toGroup)
    },

    async recordName(email, name) {
      /* Writes nothing when the name is unchanged, which is nearly every answer. */
      let isAnother = or(isNull(invitableGroups.name), ne(invitableGroups.name, name))
      await oneAtATime(database, () =>
        database.updateMany(
          invitableGroups,
          { name },
          { where: and(eq(invitableGroups.email, email), isAnother) },
        ),
      )
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')
          return (await transaction.delete(invitableGroups, id)) ? DONE : REFUSED('not-found')
        }),
      )
    },

    async seed(email, name, when) {
      await oneAtATime(database, () =>
        database
          .query(invitableGroups)
          .upsert(
            { added_at: stamp(when), email, id: newRowId(), name },
            { conflictTarget: ['email'], update: {} },
          ),
      )
    },
  }
}
