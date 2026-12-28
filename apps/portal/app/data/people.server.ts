import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { people } from './schema.generated.ts'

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
   * link, nor the list of administrators, which also says who added each. One seen since
   * `seenBefore` stays, as their session may not be written yet.
   * Answers how many went.
   */
  sweep(seenBefore: Temporal.Instant): Promise<number>
}

export function createPeopleStore(database: Database): PeopleStore {
  return {
    async displayName(email) {
      let person = await database.find(people, { email })
      return person?.display_name || null
    },

    async recordSignIn(email, displayName, when) {
      await oneAtATime(database, () =>
        database
          .query(people)
          .upsert({ display_name: displayName, email, last_seen_at: stamp(when) }),
      )
    },

    sweep(seenBefore) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM people
            WHERE last_seen_at < ${stamp(seenBefore)}
              AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = people.email)
              AND NOT EXISTS (
                SELECT 1 FROM administrators WHERE people.email IN (email, added_by)
              )
              AND NOT EXISTS (SELECT 1 FROM links WHERE updated_by = people.email)`,
        )
        return result.affectedRows ?? 0
      })
    },
  }
}
