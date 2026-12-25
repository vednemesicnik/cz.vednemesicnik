import { createController } from 'remix/router'

import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { routes } from '../../../routes.ts'
import { createConnectAccountAction } from './connect-account.ts'
import { createFinishConnectionAction } from './finish-connection.ts'

export type AccountDependencies = {
  account: AppAccount
  consent: AccountConsent
}

/** Connecting the account the app calls Google's APIs as (`16c`): the way to Google and back. */
export default function createAccountController({ account, consent }: AccountDependencies) {
  return createController(routes.settings.account, {
    actions: {
      callback: createFinishConnectionAction(account, consent),
      connect: createConnectAccountAction(consent),
    },
  })
}
