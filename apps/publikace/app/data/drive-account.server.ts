import type { Database } from 'remix/data-table'
import {
  type AccountStore,
  createAccountStore,
} from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { ACCOUNT_FIELD } from '../domain/settings-fields.ts'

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
  return createAccountStore(database, {
    area: 'drive',
    changeField: ACCOUNT_FIELD,
    key,
    reportError,
    table: 'drive_account',
  })
}
