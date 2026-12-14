import { flashConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'

import type { AccountConsent } from '../../../app-account/consent.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToAccounts } from './back-to-accounts.ts'

/** _Připojit účet_ and _Připojit znovu_ (`16c`): to Google's consent. */
export function createConnectAccountAction(consent: AccountConsent) {
  return createAction(routes.settings.account.connect, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let toGoogle = consent.start(context)
      if (toGoogle !== null) return toGoogle
      flashConnectionRefusal(context.get(Session), { reason: 'failed' })
      return backToAccounts()
    },
  })
}
