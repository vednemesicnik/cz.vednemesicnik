import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { normalizeAddress } from '../domain/public/invitees.ts'
import { stamp } from '../domain/time.ts'

/**
 * The Google groups a meeting may invite (`security.md` § Directory): the invitee search shows no
 * other group and a meeting saves no other. The code holds none; Settings lists them (#1300).
 */

export type InvitableGroupStore = {
  /** Adds a group to the list; one already there is left as it is. */
  add(email: string, name: string | null, when: Temporal.Instant): Promise<void>
  /** The listed addresses, lower-cased. */
  emails(): Promise<Set<string>>
}

export function createInvitableGroupStore(database: Database): InvitableGroupStore {
  return {
    async add(email, name, when) {
      await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO invitable_groups (email, name, added_at)
            VALUES (${normalizeAddress(email)}, ${name}, ${stamp(when)})
            ON CONFLICT (email) DO NOTHING`,
        ),
      )
    },

    async emails() {
      let result = await database.exec(sql`SELECT email FROM invitable_groups`)
      return new Set((result.rows ?? []).map((row) => String(row['email'])))
    },
  }
}
