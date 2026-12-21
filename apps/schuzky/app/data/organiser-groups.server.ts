import type { Database } from 'remix/data-table'
import { and, eq, isNull, ne, or, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { organiserGroups, type OrganiserGroupsRow } from './schema.generated.ts'
import { type ChangeResult, DONE, isAdministrator, REFUSED } from './users.server.ts'

/**
 * The Google groups whose members may create meetings (`16a`). The code holds none; only an
 * administrator changes the list, checked inside the same transaction as the change.
 */

export type OrganiserGroup = {
  addedAt: Temporal.Instant
  email: string
  id: string
  /** The group's name in Google Workspace, as the membership service last gave it. */
  name: string | null
}

export type OrganiserGroupStore = {
  add(
    actor: string,
    email: string,
    name: string | null,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
  list(): Promise<OrganiserGroup[]>
  /**
   * Keeps a listed group's name up to date with the membership service. Only a name replaces a
   * name, and a group not in the list is left alone.
   */
  recordName(email: string, name: string): Promise<void>
  remove(actor: string, id: string): Promise<ChangeResult>
}

function toGroup(row: OrganiserGroupsRow): OrganiserGroup {
  return {
    addedAt: Temporal.Instant.from(row.added_at),
    email: row.email,
    id: row.id,
    name: row.name,
  }
}

export function createOrganiserGroupStore(database: Database): OrganiserGroupStore {
  return {
    add(actor, email, name, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')
          if ((await transaction.findOne(organiserGroups, { where: { email } })) !== null) {
            return REFUSED('duplicate')
          }

          await transaction.create(organiserGroups, {
            added_at: stamp(when),
            email,
            id: newRowId(),
            name,
          })
          return DONE
        }),
      )
    },

    async list() {
      /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
      let result = await database.exec(sql`SELECT * FROM organiser_groups ORDER BY added_at, rowid`)
      return readTableRows(organiserGroups, result).map(toGroup)
    },

    async recordName(email, name) {
      /* Writes nothing when the name is unchanged, which is nearly every answer. */
      let isAnother = or(isNull(organiserGroups.name), ne(organiserGroups.name, name))
      await oneAtATime(database, () =>
        database.updateMany(
          organiserGroups,
          { name },
          { where: and(eq(organiserGroups.email, email), isAnother) },
        ),
      )
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await isAdministrator(transaction, actor))) return REFUSED('not-admin')
          return (await transaction.delete(organiserGroups, id)) ? DONE : REFUSED('not-found')
        }),
      )
    },
  }
}
