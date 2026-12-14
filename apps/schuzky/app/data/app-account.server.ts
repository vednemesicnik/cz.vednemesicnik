import {
  type AccountStore,
  createAccountStore,
} from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

/** What the account is called in the app's log lines and error reports. */
export const ACCOUNT_AREA = 'account'

/** The account the app calls Google's APIs as, with its encrypted token: the row of `app_account`. */
export function createAppAccountStore(
  database: Database,
  options: {
    /** Encrypts the refresh token (`tokenKey()`). */
    key: Buffer
    reportError?: ReportError
  },
): AccountStore {
  return createAccountStore(database, { ...options, area: ACCOUNT_AREA, table: 'app_account' })
}
