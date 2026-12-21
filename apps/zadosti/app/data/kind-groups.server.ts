import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { groupChanges, kindGroups } from './schema.generated.ts'

/**
 * The Google group that decides each kind of request, set in Settings (`20f`, `20w`), and every
 * change of it, kept for good: who set which group when is the record of who could see a queue.
 */

/** One line of _Změny skupin_ (`20f`), newest first. */
export type GroupChange = {
  at: Temporal.Instant
  /** Who changed it: their Google name, else their address. */
  by: string
  id: string
  kind: string
  newGroup: string | null
  oldGroup: string | null
}

export type KindGroupStore = {
  /** Every kind's group, by the kind's ID; a kind with none is left out. */
  all(): Promise<Map<string, string>>
  /** Every change of a group, newest first. */
  changes(): Promise<GroupChange[]>
  /**
   * Sets a kind's group, or takes it away with `null`, and writes the change with who made it, in
   * one transaction. Answers `false` when the group already stood so and nothing was written.
   */
  setGroup(
    kind: string,
    group: string | null,
    personId: string,
    at: Temporal.Instant,
  ): Promise<boolean>
}

export function createKindGroupStore(database: Database): KindGroupStore {
  return {
    async all() {
      let rows = await database.findMany(kindGroups)
      return new Map(rows.map((row) => [row.kind, row.group_email]))
    },

    async changes() {
      /* In SQL, because the builder has no `rowid`, which tells two changes of one moment apart. */
      let result = await database.exec(
        sql`SELECT group_changes.*, coalesce(people.display_name, people.email) AS person_name
            FROM group_changes JOIN people ON people.id = group_changes.person_id
            ORDER BY group_changes.at DESC, group_changes.rowid DESC`,
      )
      let names = (result.rows ?? []).map((row) => readRow('people', row).text('person_name'))
      return readTableRows(groupChanges, result).map((row, index) => ({
        at: Temporal.Instant.from(row.at),
        by: names[index]!,
        id: row.id,
        kind: row.kind,
        newGroup: row.new_group,
        oldGroup: row.old_group,
      }))
    },

    setGroup(kind, group, personId, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let current = await transaction.findOne(kindGroups, { where: { kind } })
          let oldGroup = current?.group_email ?? null
          if (oldGroup === group) return false
          if (group === null) {
            await transaction.deleteMany(kindGroups, { where: { kind } })
          } else if (current === null) {
            await transaction.create(kindGroups, { group_email: group, id: newRowId(), kind })
          } else {
            await transaction.update(kindGroups, current.id, { group_email: group })
          }
          await transaction.create(groupChanges, {
            at: stamp(at),
            id: newRowId(),
            kind,
            new_group: group,
            old_group: oldGroup,
            person_id: personId,
          })
          return true
        }),
      )
    },
  }
}
