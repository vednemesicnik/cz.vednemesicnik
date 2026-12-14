import { createContextKey, type Middleware } from 'remix/router'

import type { DriveAccountStore } from '../data/drive-account.server.ts'

/** The Drive account's store and the one address it may be. Read with `context.get(DriveAccount)`. */
export type DriveAccountContext = {
  /** `publikace.app@…`, lower-cased: the only account a connection accepts. */
  expectedEmail: string
  store: DriveAccountStore
}

export const DriveAccount = createContextKey<DriveAccountContext>()

/**
 * Handed in rather than built here, like the access list, so a test runs on its own database and
 * its own expected account.
 */
export function loadDriveAccount(
  driveAccount: DriveAccountContext,
): Middleware<{ key: typeof DriveAccount; property: 'driveAccount'; value: DriveAccountContext }> {
  return (context, next) => {
    context.set(DriveAccount, driveAccount)
    return next()
  }
}
