import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'
import type { Database } from 'remix/data-table'

import { createUserStore } from '../data/users.server.ts'

/**
 * A sign-in writes its user a moment before its session, with the membership service asked in
 * between, so a user who signed in this recently is left to the next night.
 */
const SIGN_IN_GRACE = Temporal.Duration.from({ hours: 1 })

/**
 * Deletes the sessions that expired and then the users nothing keeps: no session, no meeting and
 * not the administrator role (`security.md` § Personal data).
 */
export async function sweepSessions(database: Database, at: Temporal.Instant): Promise<void> {
  await sweepExpiredSessions(database, at)
  await createUserStore(database).sweep(at.subtract(SIGN_IN_GRACE))
}
