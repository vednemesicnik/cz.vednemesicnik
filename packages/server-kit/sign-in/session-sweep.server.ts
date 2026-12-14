import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from '../database.server.ts'
import { stamp } from '../stamp.ts'

/** Deletes every session whose seven days are over. Answers how many went. */
export function sweepExpiredSessions(database: Database, at: Temporal.Instant): Promise<number> {
  return oneAtATime(database, async () => {
    let result = await database.exec(sql`DELETE FROM sessions WHERE expires_at <= ${stamp(at)}`)
    return result.affectedRows ?? 0
  })
}
