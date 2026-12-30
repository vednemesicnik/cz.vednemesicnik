import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { createConnectAccountAction } from './connect-account.ts'
import { createFinishConnectionAction } from './finish-connection.ts'

export type AccountDependencies = {
  account: AppAccount
  accountConsent: AccountConsent
}

/** Connecting the account the app calls Google's APIs as: the way to Google and back. */
export default function createAccountController({ account, accountConsent }: AccountDependencies) {
  return createController(routes.settings.account, {
    actions: {
      callback: createFinishConnectionAction(account, accountConsent),
      connect: createConnectAccountAction(accountConsent),
    },
  })
}
