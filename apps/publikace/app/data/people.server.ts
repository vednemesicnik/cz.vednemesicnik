import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'

/* A first sign-in writes the person a moment before the session, so one this new is left to the
   next run. Somebody known, whose sign-in the sweep lands in the middle of, is not spared: no
   change of theirs is lost, but connecting the app's account fails until they sign in again. */
const SIGN_IN_GRACE = Temporal.Duration.from({ hours: 1 })

/**
 * Deletes the people nothing names, and answers how many went: no session, no named account and no
 * change of Settings. A table that starts to refer to `people` is added here, which the test checks
 * against the schema. The server kit's own sweep reads a table of administrators, while here an
 * administrator is a mark on a named account.
 */
export function sweepPeople(database: Database, at: Temporal.Instant): Promise<number> {
  return oneAtATime(database, async () => {
    let result = await database.exec(
      sql`DELETE FROM people
        WHERE first_seen_at < ${stamp(at.subtract(SIGN_IN_GRACE))}
          AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = people.email)
          AND NOT EXISTS (SELECT 1 FROM access_accounts WHERE email = people.email)
          AND NOT EXISTS (SELECT 1 FROM settings_changes WHERE person_id = people.id)`,
    )
    return result.affectedRows ?? 0
  })
}
