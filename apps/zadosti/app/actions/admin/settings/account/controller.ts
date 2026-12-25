import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { createController } from 'remix/router'

import { routes } from '../../../../routes.ts'
import { createConnectAccountAction } from './connect-account.ts'
import { createFinishConnectionAction } from './finish-connection.ts'

/**
 * Connecting the account an admission is filed as (`20z`), the way to Google and back: the
 * administrator's alone, as all of Settings is.
 */
export default function createAccountController(account: AppAccount, consent: AccountConsent) {
  return createController(routes.admin.settings.account, {
    actions: {
      callback: createFinishConnectionAction(account, consent),
      connect: createConnectAccountAction(consent),
    },
  })
}
