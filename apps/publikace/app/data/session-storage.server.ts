import type { Database } from 'remix/data-table'
import type { SessionStorage } from 'remix/session'
import { createSqliteSessionStorage as createKitSessionStorage } from '@vednemesicnik/server-kit/sign-in/session-storage.server.ts'

import { SESSION_LIFETIME, sessionIdentity } from '../auth/session.server.ts'
import { now } from '../domain/time.ts'

/**
 * Publikace's sessions as rows of its `sessions` table, seven days from the sign-in (`03`,
 * rozhodnuto 17. 11. 2026). Removing a named account deletes its rows by address in the same
 * transaction (`14b`, _odhlášen ze všech zařízení_).
 */
export function createSqliteSessionStorage(
  database: Database,
  clock: () => Temporal.Instant = now,
): SessionStorage {
  return createKitSessionStorage(database, {
    clock,
    identityOf: sessionIdentity,
    lifetime: SESSION_LIFETIME,
  })
}
