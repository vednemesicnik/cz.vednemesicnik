import type { Database } from 'remix/data-table'

import { groupField } from '../domain/settings-fields.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { recordSettingsChanges } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { kindGroups } from './schema.generated.ts'

/**
 * The Google group that decides each kind of request, set in Settings (`20f`, `20w`). Every change
 * of one goes into the changes of Settings: who set which group when is the record of who could see
 * a queue.
 */

export type KindGroupStore = {
  /** Every kind's group, by the kind's ID; a kind with none is left out. */
  all(): Promise<Map<string, string>>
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
          await recordSettingsChanges(transaction, {
            at,
            changes: [{ field: groupField(kind), newValue: group, oldValue: oldGroup }],
            personId,
          })
          return true
        }),
      )
    },
  }
}
