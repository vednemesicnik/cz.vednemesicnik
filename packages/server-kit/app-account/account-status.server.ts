import { createContextKey, type Middleware, type RequestContext } from 'remix/router'

import type { AccountState } from './account-store.server.ts'
import type { AppAccount } from './connect-steps.server.ts'

/** What the banner over an app's screens reads of the account it works as. */
export type ShownAccount = { expectedEmail: string; status: AccountState['status'] }

/**
 * Whether the app's account is connected, or `null` for somebody who could do nothing about it.
 * The banner reads it from the request it is drawn in, so no page passes it down.
 */
export const AccountStatus = createContextKey<ShownAccount | null>(null)

/** @param isShown Whether the person who asks is told: the app's own policy. */
export function loadAccountStatus(
  { expectedEmail, store }: AppAccount,
  isShown: (context: Pick<RequestContext, 'get'>) => Promise<boolean> | boolean,
): Middleware<{
  key: typeof AccountStatus
  property: 'accountStatus'
  value: ShownAccount | null
}> {
  return async (context, next) => {
    if (await isShown(context)) {
      context.set(AccountStatus, { expectedEmail, status: (await store.state()).status })
    }
    return next()
  }
}
