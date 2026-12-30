import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { startConnection } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { createAction } from 'remix/router'

import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import { backToAccounts } from './back-to-accounts.ts'

/** _Připojit účet_ and _Připojit znovu_: to Google's consent. */
export function createConnectAccountAction(consent: AccountConsent) {
  return createAction(routes.settings.account.connect, {
    middleware: [requireAdministrator()],
    async handler(context) {
      return (await startConnection(context, consent)) ?? backToAccounts()
    },
  })
}
