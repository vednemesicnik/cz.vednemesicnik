import {
  type AccessToken,
  type AccountToken,
  type AccountTokenOptions,
  createAccountToken,
} from '@vednemesicnik/server-kit/app-account/access-token.server.ts'

import { DRIVE_TIMEOUT_MS } from './http.server.ts'

/**
 * A token for one call to Drive, or why there is none. `unavailable` is what a Drive action
 * reports as _Disk teď neodpovídá_ (`11c`).
 */
export type DriveAccessToken = AccessToken

/** The Drive account's access token, one for the process, and the `fetch` the Drive calls go through. */
export type DriveToken = AccountToken

/**
 * The one door every call to Drive goes through: the server kit's access token of an app's
 * account, which also turns the account _Odpojeno_ (`14c`).
 */
export function createDriveToken(options: Omit<AccountTokenOptions, 'area'>): DriveToken {
  return createAccountToken({ timeoutMs: DRIVE_TIMEOUT_MS, ...options, area: 'drive' })
}
