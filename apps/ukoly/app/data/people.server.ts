import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { stamp } from '../domain/time.ts'
import { people } from './schema.generated.ts'

/**
 * Everybody who signed in, with the name Google gave at the latest sign-in
 * (`architecture.md` § Data model). A board, and later a task and its history, names a person by
 * `id`. The rows give nobody a right: those are the groups' and the administrators'.
 */
export type Person = {
  /** `null` when Google gave none. */
  displayName: string | null
  email: string
  id: string
}

export type PeopleStore = {
  /** The address of each of these people who has a row, by their `id`. */
  emailsOf(ids: readonly string[]): Promise<Map<string, string>>
  /** The person with this address, or `null` for one who never signed in. */
  find(email: string): Promise<Person | null>
  /** Writes a sign-in: the row if there is none, and the name Google gave now. */
  recordSignIn(email: string, displayName: string, when: Temporal.Instant): Promise<void>
  /**
   * Deletes the people nothing names (`security.md` § Personal data): no task, solver, event,
   * deleted-task line, board, change of Settings or session, nor the list of administrators, which
   * also says who added each. One first seen since `seenBefore` stays, as their session may not be written yet.
   */
  sweep(seenBefore: Temporal.Instant): Promise<void>
}

export function createPeopleStore(database: Database): PeopleStore {
  return {
    async emailsOf(ids) {
      let rows = await Promise.all(ids.map((id) => database.find(people, id)))
      return new Map(rows.flatMap((row) => (row === null ? [] : [[row.id, row.email]])))
    },

    async find(email) {
      let row = await database.findOne(people, { where: { email } })
      if (row === null) return null
      return { displayName: row.display_name || null, email: row.email, id: row.id }
    },

    recordSignIn(email, displayName, when) {
      return oneAtATime(database, async () => {
        let known = await database.findOne(people, { where: { email } })
        if (known !== null) {
          await database.update(people, known.id, { display_name: displayName })
          return
        }
        await database.create(people, {
          display_name: displayName,
          email,
          first_seen_at: stamp(when),
          id: newRowId(),
        })
      })
    },

    sweep(seenBefore) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`DELETE FROM people
            WHERE first_seen_at < ${stamp(seenBefore)}
              AND NOT EXISTS (SELECT 1 FROM tasks WHERE created_by = people.id)
              AND NOT EXISTS (SELECT 1 FROM solvers WHERE person_id = people.id)
              AND NOT EXISTS (SELECT 1 FROM task_events WHERE person_id = people.id)
              AND NOT EXISTS (SELECT 1 FROM deleted_tasks WHERE deleted_by = people.id)
              AND NOT EXISTS (SELECT 1 FROM boards WHERE created_by = people.id)
              AND NOT EXISTS (SELECT 1 FROM settings_changes WHERE person_id = people.id)
              AND NOT EXISTS (
                SELECT 1 FROM administrators WHERE people.email IN (email, added_by)
              )
              AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = people.email)`,
        )
      })
    },
  }
}
