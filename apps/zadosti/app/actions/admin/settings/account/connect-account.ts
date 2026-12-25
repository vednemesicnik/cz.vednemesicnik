import { startConnection } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { createAction } from 'remix/router'

import { requireDecider } from '../../../../middleware/auth.server.ts'
import { routes } from '../../../../routes.ts'
import { backToAccount } from './back-to-account.ts'

/** _Připojit účet_ and _Připojit znovu_ (`20z`): to Google's consent. */
export function createConnectAccountAction(consent: AccountConsent) {
  return createAction(routes.admin.settings.account.connect, {
    middleware: [requireDecider()],
    async handler(context) {
      if (!context.auth.identity.access.isAdministrator) {
        return new Response('Not Found', { status: 404 })
      }
      return (await startConnection(context, consent)) ?? backToAccount()
    },
  })
}
