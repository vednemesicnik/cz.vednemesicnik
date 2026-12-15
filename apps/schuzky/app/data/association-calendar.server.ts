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
  /** Whether an event in it may have a Google Meet link, as Google last said. */
  hasMeet: boolean
  /** Google's id of the calendar. */
  id: string
  /** What Google last called it. */
  name: string
}

export type AssociationCalendarStore = {
  /** `null` until an administrator picks one. */
  find(): Promise<AssociationCalendar | null>
  /**
   * Keeps what Google says of the picked calendar, unless another has been picked meanwhile, and
   * its name with every event in it.
   */
  record(calendar: AssociationCalendar): Promise<void>
  /** Google refused an event with a Meet link in the calendar `id`. */
  recordWithoutMeet(id: string): Promise<void>
  save(actor: string, calendar: AssociationCalendar, when: Temporal.Instant): Promise<ChangeResult>
}

export function createAssociationCalendarStore(database: Database): AssociationCalendarStore {
  return {
    async find() {
      let result = await database.exec(
        sql`SELECT calendar_id, has_meet, name FROM association_calendar`,
      )
      let row = result.rows?.[0]
      return row === undefined
        ? null
        : {
            hasMeet: row['has_meet'] === 1,
            id: String(row['calendar_id']),
            name: String(row['name']),
          }
    },

    record({ hasMeet, id, name }) {
      let meet = hasMeet ? 1 : 0
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          // `<>` writes nothing when Google says the same as before, which is nearly every answer.
          await db.exec(
            sql`UPDATE association_calendar SET name = ${name}, has_meet = ${meet}
              WHERE calendar_id = ${id} AND (name <> ${name} OR has_meet <> ${meet})`,
          )
          await db.exec(
            sql`UPDATE calendar_events SET calendar_name = ${name}
              WHERE calendar_id = ${id} AND calendar_name <> ${name}`,
          )
        }),
      )
    },

    async recordWithoutMeet(id) {
      await oneAtATime(database, () =>
        database.exec(sql`UPDATE association_calendar SET has_meet = 0 WHERE calendar_id = ${id}`),
      )
    },

    save(actor, { hasMeet, id, name }, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await isAdministrator(db, actor))) return REFUSED('not-admin')
          await db.exec(
            sql`INSERT INTO association_calendar (id, calendar_id, name, has_meet, chosen_at)
              VALUES (1, ${id}, ${name}, ${hasMeet ? 1 : 0}, ${stamp(when)})
              ON CONFLICT (id) DO UPDATE SET
                calendar_id = excluded.calendar_id,
                name = excluded.name,
                has_meet = excluded.has_meet,
                chosen_at = excluded.chosen_at`,
          )
          return DONE
        }),
      )
    },
  }
}
