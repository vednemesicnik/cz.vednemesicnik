import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { normalizeEmail } from '../domain/email.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * Everybody who signed in to the administration: the administrator and the members of the
 * kinds' groups. A decision, a correction and a change of a group name who made it by this row,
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
  /** Deletes the people no request, event or group change names. Answers how many went. */
  sweepUnnamed(): Promise<number>
}

type Row = Record<string, unknown>

function personOf(row: Row): Person {
  let displayName = row['display_name']
  return {
    displayName: typeof displayName === 'string' && displayName !== '' ? displayName : null,
    email: String(row['email']),
    id: String(row['id']),
  }
}

export function createPersonStore(database: Database): PersonStore {
  return {
    async find(email) {
      let result = await database.exec(
        sql`SELECT id, email, display_name FROM people WHERE email = ${normalizeEmail(email)}`,
      )
      let row = result.rows?.[0]
      return row === undefined ? null : personOf(row)
    },

    record(email, displayName, at) {
      let address = normalizeEmail(email)
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`INSERT INTO people (id, email, display_name, first_seen_at)
              VALUES (${newRowId()}, ${address}, ${displayName}, ${stamp(at)})
              ON CONFLICT (email) DO UPDATE
                SET display_name = coalesce(excluded.display_name, people.display_name)
              RETURNING id, email, display_name`,
        )
        let row = result.rows?.[0]
        if (row === undefined) throw new Error('The person was not recorded.')
        return personOf(row)
      })
    },

    sweepUnnamed() {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM people
              WHERE id NOT IN (SELECT decided_by FROM requests WHERE decided_by IS NOT NULL)
                AND id NOT IN (SELECT person_id FROM request_events WHERE person_id IS NOT NULL)
                AND id NOT IN (SELECT person_id FROM group_changes)
                AND NOT EXISTS (SELECT 1 FROM sessions WHERE sessions.email = people.email)`,
        )
        return result.affectedRows ?? 0
      })
    },
  }
}
