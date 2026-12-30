import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'
import type { Database } from 'remix/data-table'

import { createPeopleStore } from '../data/people.server.ts'
import { createSignatureStore } from '../data/signatures.server.ts'

/**
 * A first sign-in writes its person a moment before the session, and an upload its image a moment
 * before whoever signs with it. Either is left to the next night. Somebody known, whose sign-in the
 * sweep lands in the middle of, has set nothing to lose and signs in again.
 */
const HALF_WRITTEN_GRACE = Temporal.Duration.from({ hours: 1 })

/**
 * Deletes the sessions that expired, then the people nothing keeps and the signatures nothing
 * prints (`security.md` § Personal data).
 */
export async function sweepSessions(database: Database, at: Temporal.Instant): Promise<void> {
  let before = at.subtract(HALF_WRITTEN_GRACE)
  await sweepExpiredSessions(database, at)
  await createPeopleStore(database).sweepPeople(before)
  await createSignatureStore(database).sweepSignatures(before)
}
