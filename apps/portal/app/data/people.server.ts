import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'

/**
 * The people who signed in, by address, with the name Google gave at the latest sign-in
 * (`architecture.md` § What it keeps). The rows name nobody's rights: those are the groups' and
 * the administrators'.
 */
export type PeopleStore = {
  /** The name Google gave the address at its latest sign-in, or `null` for one never seen. */
  displayName(email: string): Promise<string | null>
  /** Writes a sign-in: the row if there is none, the name Google gave and when. */
  recordSignIn(email: string, displayName: string, when: Temporal.Instant): Promise<void>
  /**
   * Deletes the people nothing names (`security.md` § Personal data): no session, no
   * administrator, no link, no guide and no guide's event. One seen since `seenBefore` stays, as their session may not be
   * written yet.
   * Answers how many went.
   */
  sweep(seenBefore: Temporal.Instant): Promise<number>
}

export function createPeopleStore(database: Database): PeopleStore {
  return {
    async displayName(email) {
      let result = await database.exec(sql`SELECT display_name FROM people WHERE email = ${email}`)
      let name = result.rows?.[0]?.['display_name']
      return typeof name === 'string' && name !== '' ? name : null
    },

    async recordSignIn(email, displayName, when) {
      await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO people (email, display_name, last_seen_at)
            VALUES (${email}, ${displayName}, ${stamp(when)})
            ON CONFLICT (email) DO UPDATE SET
              display_name = excluded.display_name,
              last_seen_at = excluded.last_seen_at`,
        ),
      )
    },

    sweep(seenBefore) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM people
            WHERE last_seen_at < ${stamp(seenBefore)}
              AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = people.email)
              AND NOT EXISTS (SELECT 1 FROM administrators WHERE email = people.email)
              AND NOT EXISTS (SELECT 1 FROM links WHERE updated_by = people.email)
              AND NOT EXISTS (SELECT 1 FROM guides WHERE updated_by = people.email)
              AND NOT EXISTS (SELECT 1 FROM guide_events WHERE actor_email = people.email)`,
        )
        return result.affectedRows ?? 0
      })
    },
  }
}
