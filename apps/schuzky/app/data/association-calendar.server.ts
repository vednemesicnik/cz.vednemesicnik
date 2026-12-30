import type { Database } from 'remix/data-table'
import { and, eq, ne, or } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { recordSettingsChangesOf } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { recordedCalendar } from '../domain/recorded-calendar.ts'
import { CALENDAR_FIELD } from '../domain/settings-fields.ts'
import { stamp } from '../domain/time.ts'
import {
  associationCalendar,
  type AssociationCalendarRow,
  calendarEvents,
} from './schema.generated.ts'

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

/** Only an administrator picks the calendar, so a refusal is always a role lost meanwhile. */
export type CalendarSave = { ok: false; reason: 'not-admin' } | { ok: true }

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
  save(actor: string, calendar: AssociationCalendar, when: Temporal.Instant): Promise<CalendarSave>
}

/* The table holds one row, the calendar picked. */
const ROW_ID = 1

export function createAssociationCalendarStore(database: Database): AssociationCalendarStore {
  return {
    async find() {
      let row = await database.find(associationCalendar, ROW_ID)
      return row === null ? null : { hasMeet: row.has_meet, id: row.calendar_id, name: row.name }
    },

    record({ hasMeet, id, name }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* `ne` writes nothing when Google says the same as before, which is nearly every answer. */
          await transaction.updateMany(
            associationCalendar,
            { has_meet: hasMeet, name },
            {
              where: and(
                eq(associationCalendar.calendar_id, id),
                or(ne(associationCalendar.name, name), ne(associationCalendar.has_meet, hasMeet)),
              ),
            },
          )
          await transaction.updateMany(
            calendarEvents,
            { calendar_name: name },
            {
              where: and(
                eq(calendarEvents.calendar_id, id),
                ne(calendarEvents.calendar_name, name),
              ),
            },
          )
        }),
      )
    },

    async recordWithoutMeet(id) {
      await oneAtATime(database, () =>
        database.updateMany(
          associationCalendar,
          { has_meet: false },
          { where: { calendar_id: id } },
        ),
      )
    },

    save(actor, { hasMeet, id, name }, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<CalendarSave> => {
          if (!(await administers(transaction, actor))) return { ok: false, reason: 'not-admin' }
          let former = await transaction.find(associationCalendar, ROW_ID)
          let row: AssociationCalendarRow = {
            calendar_id: id,
            chosen_at: stamp(when),
            has_meet: hasMeet,
            id: ROW_ID,
            name,
          }
          await transaction.query(associationCalendar).upsert(row)
          /* A calendar renamed in Google is still the one that was picked. */
          if (former?.calendar_id === id) return { ok: true }
          await recordSettingsChangesOf(transaction, {
            actor,
            at: when,
            changes: [
              {
                field: CALENDAR_FIELD,
                newValue: recordedCalendar({ id, name }),
                oldValue:
                  former === null
                    ? null
                    : recordedCalendar({ id: former.calendar_id, name: former.name }),
              },
            ],
          })
          return { ok: true }
        }),
      )
    },
  }
}
