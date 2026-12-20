import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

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

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

export function createKindGroupStore(database: Database): KindGroupStore {
  return {
    async all() {
      let result = await database.exec(sql`SELECT kind, group_email FROM kind_groups`)
      return new Map(
        (result.rows ?? []).map((row) => [String(row['kind']), String(row['group_email'])]),
      )
    },

    async changes() {
      let result = await database.exec(
        sql`SELECT group_changes.id, kind, old_group, new_group, at,
              coalesce(people.display_name, people.email) AS person
            FROM group_changes JOIN people ON people.id = group_changes.person_id
            ORDER BY at DESC, group_changes.rowid DESC`,
      )
      return (result.rows ?? []).map((row) => ({
        at: Temporal.Instant.from(String(row['at'])),
        by: String(row['person']),
        id: String(row['id']),
        kind: String(row['kind']),
        newGroup: textOrNull(row['new_group']),
        oldGroup: textOrNull(row['old_group']),
      }))
    },

    setGroup(kind, group, personId, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let current = await transaction.exec(
            sql`SELECT group_email FROM kind_groups WHERE kind = ${kind}`,
          )
          let oldGroup = textOrNull(current.rows?.[0]?.['group_email'])
          if (oldGroup === group) return false
          if (group === null) {
            await transaction.exec(sql`DELETE FROM kind_groups WHERE kind = ${kind}`)
          } else {
            await transaction.exec(
              sql`INSERT INTO kind_groups (id, kind, group_email)
                  VALUES (${newRowId()}, ${kind}, ${group})
                  ON CONFLICT (kind) DO UPDATE SET group_email = excluded.group_email`,
            )
          }
          await transaction.exec(
            sql`INSERT INTO group_changes (id, kind, old_group, new_group, person_id, at)
                VALUES (${newRowId()}, ${kind}, ${oldGroup}, ${group}, ${personId}, ${stamp(at)})`,
          )
          return true
        }),
      )
    },
  }
}
