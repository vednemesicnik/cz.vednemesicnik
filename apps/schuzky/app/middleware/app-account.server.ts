import type {
  AccountState,
  AccountStore,
} from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware } from 'remix/router'

import type { SignedInUser } from './auth.server.ts'

/** The account the app calls Google's APIs as. */
export type AppAccount = {
  /** `schuzky.app@…`, lower-cased: the only account a connection accepts. */
  expectedEmail: string
  store: AccountStore
}

/** What the banner over the administrators' screens reads of the account. */
export type ShownAccount = { expectedEmail: string; status: AccountState['status'] }

/**
 * Whether the app's account is connected, for the banner over every screen of an administrator
 * (`16c`), and `null` for anybody else, who could do nothing about it. The banner reads it from the
 * request it is drawn in, so no page passes it down.
 */
export const AccountStatus = createContextKey<ShownAccount | null>(null)

export function loadAccountStatus({ expectedEmail, store }: AppAccount): Middleware<{
  key: typeof AccountStatus
  property: 'accountStatus'
  value: ShownAccount | null
}> {
  return async (context, next) => {
    let state = context.get(Auth)
    if (state?.ok === true && (state.identity as SignedInUser).isAdmin) {
      context.set(AccountStatus, { expectedEmail, status: (await store.state()).status })
    }
    return next()
  }
}
