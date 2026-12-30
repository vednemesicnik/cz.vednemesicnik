import {
  type AppAccount,
  finishConnection,
} from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { ACCOUNT_AREA } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { createAction } from 'remix/router'

import { APP_ACCOUNT_SCOPES } from '../../../domain/app-account.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import { backToAccounts } from './back-to-accounts.ts'

/** The return from Google's consent, back to the card, which says how it went. */
export function createFinishConnectionAction(account: AppAccount, consent: AccountConsent) {
  return createAction(routes.settings.account.callback, {
    /* An expired sign-in comes back to Settings, not here: Google's code is spent once used, and a
       second visit could only fail. */
    middleware: [requireAdministrator({ returnTo: routes.settings.index.href() })],
    async handler(context) {
      await finishConnection(context, {
        account,
        area: ACCOUNT_AREA,
        at: Temporal.Now.instant(),
        by: context.auth.identity.email,
        consent,
        scopes: APP_ACCOUNT_SCOPES,
      })
      return backToAccounts()
    },
  })
}
