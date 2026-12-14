import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, isAdministrator, REFUSED } from './users.server.ts'

/**
 * The calendar confirmed meetings are written into (`16a`, `16i`). Only an administrator picks it,
 * checked inside the same transaction as the change. Changing it moves nothing: a meeting's event
 * keeps the id of the calendar it was created in.
 */

export type AssociationCalendar = {
  /** Google's id of the calendar. */
  id: string
  /** What Google last called it. */
  name: string
}

export type AssociationCalendarStore = {
  /** `null` until an administrator picks one. */
  find(): Promise<AssociationCalendar | null>
  /** Keeps the name up to date with Google, unless another calendar has been picked meanwhile. */
  recordName(id: string, name: string): Promise<void>
  save(actor: string, calendar: AssociationCalendar, when: Temporal.Instant): Promise<ChangeResult>
}

export function createAssociationCalendarStore(database: Database): AssociationCalendarStore {
  return {
    async find() {
      let result = await database.exec(sql`SELECT calendar_id, name FROM association_calendar`)
      let row = result.rows?.[0]
      return row === undefined
        ? null
        : { id: String(row['calendar_id']), name: String(row['name']) }
    },

    async recordName(id, name) {
      // `<>` writes nothing when the name is unchanged, which is nearly every answer.
      await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE association_calendar SET name = ${name}
            WHERE calendar_id = ${id} AND name <> ${name}`,
        ),
      )
    },

    save(actor, { id, name }, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAdministrator(db, actor))) return REFUSED('not-admin')
          await db.exec(
            sql`INSERT INTO association_calendar (id, calendar_id, name, chosen_at)
              VALUES (1, ${id}, ${name}, ${stamp(when)})
              ON CONFLICT (id) DO UPDATE SET
                calendar_id = excluded.calendar_id,
                name = excluded.name,
                chosen_at = excluded.chosen_at`,
          )
          return DONE
        }),
      )
    },
  }
}
