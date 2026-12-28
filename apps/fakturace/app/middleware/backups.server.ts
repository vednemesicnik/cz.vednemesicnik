import type { DatabaseBackup } from '../gas/database-backup.server.ts'
import { createDatabaseBackup } from '../gas/environment.server.ts'

/**
 * The one backup service the process files through, built on first use.
 *
 * No context key and no middleware, unlike `Documents` and `Mail`, and for a reason
 * between theirs and the bounce reader's: the writing is a background schedule, and the
 * one thing in the request path that touches this only **reads the heartbeat** —
 * Nastavení, saying when the last snapshot landed. A context key would be ceremony around
 * a single call that holds nothing belonging to a person.
 *
 * Memoised rather than module-level so that importing this file does not build a primitive
 * as a side effect — and called while the server starts, which keeps
 * `createDatabaseBackup`'s promise that a misconfigured production process dies at boot
 * rather than on the night of the first backup.
 */
let shared: DatabaseBackup | null = null

export function defaultDatabaseBackup(): DatabaseBackup {
  shared ??= createDatabaseBackup()
  return shared
}
