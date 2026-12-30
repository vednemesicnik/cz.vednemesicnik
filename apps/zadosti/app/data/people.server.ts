import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { normalizeEmail } from '../domain/email.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { people, type PeopleRow } from './schema.generated.ts'

/**
 * Everybody who signed in to the administration: the administrator and the members of the
 * kinds' groups. A decision, a correction and a change of Settings name who made it by this row,
 * so a person keeps it while anything names them; the nightly retention deletes the rest.
 */

export type Person = {
  displayName: string | null
  email: string
  id: string
}

export type PersonStore = {
  /** The person with this address, or `null` when they never signed in. */
  find(email: string): Promise<Person | null>
  /** Lists a person at their sign-in, or keeps the name Google gives now. Answers the row. */
  record(email: string, displayName: string | null, at: Temporal.Instant): Promise<Person>
  /**
   * Deletes the people no request, event, admission or change of Settings names. Answers how many
   * went.
   */
  sweepUnnamed(): Promise<number>
}

function personOf(row: PeopleRow): Person {
  return { displayName: row.display_name || null, email: row.email, id: row.id }
}

export function createPersonStore(database: Database): PersonStore {
  return {
    async find(email) {
      let row = await database.findOne(people, { where: { email: normalizeEmail(email) } })
      return row === null ? null : personOf(row)
    },

    record(email, displayName, at) {
      let address = normalizeEmail(email)
      return oneAtATime(database, async () => {
        let known = await database.findOne(people, { where: { email: address } })
        if (known === null) {
          let person: PeopleRow = {
            display_name: displayName,
            email: address,
            first_seen_at: stamp(at),
            id: newRowId(),
          }
          return personOf(await database.create(people, person, { returnRow: true }))
        }
        if (displayName === null) return personOf(known)
        return personOf(await database.update(people, known.id, { display_name: displayName }))
      })
    },

    sweepUnnamed() {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM people
              WHERE id NOT IN (SELECT decided_by FROM requests WHERE decided_by IS NOT NULL)
                AND id NOT IN (SELECT person_id FROM request_events WHERE person_id IS NOT NULL)
                AND id NOT IN (SELECT person_id FROM settings_changes)
                AND id NOT IN (SELECT person_id FROM membership_admissions)
                AND NOT EXISTS (SELECT 1 FROM sessions WHERE sessions.email = people.email)`,
        )
        return result.affectedRows ?? 0
      })
    },
  }
}
