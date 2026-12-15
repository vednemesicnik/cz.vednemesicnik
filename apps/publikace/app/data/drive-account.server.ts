import type { Database } from 'remix/data-table'
import {
  type AccountState,
  type AccountStore,
  createAccountStore,
} from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

/** Where the account stands: never connected, connected, or _Odpojeno_. */
export type DriveAccountState = AccountState

export type DriveAccountStore = AccountStore

/**
 * The account the app acts as on Drive, `publikace.app@`, and its refresh token: the server kit's
 * store of an app's account on the `drive_account` table.
 *
 * @param key `DRIVE_TOKEN_KEY` (`driveTokenKey()`).
 */
export function createDriveAccountStore(
  database: Database,
  key: Buffer,
  reportError?: ReportError,
): DriveAccountStore {
  return createAccountStore(database, { area: 'drive', key, reportError, table: 'drive_account' })
}
