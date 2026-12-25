import {
  type AppAccount,
  finishConnection,
} from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { createAction } from 'remix/router'

import { ACCOUNT_AREA } from '../../../data/app-account.server.ts'
import { APP_ACCOUNT_SCOPES, connectedToast } from '../../../domain/app-account.ts'
import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToAccounts } from './back-to-accounts.ts'

/** The return from Google's consent (`16c`), back to the card, which says how it went. */
export function createFinishConnectionAction(account: AppAccount, consent: AccountConsent) {
  return createAction(routes.settings.account.callback, {
    /* An expired sign-in comes back to Settings, not here: Google's code is spent once used, and a
       second visit could only fail. */
    middleware: [requireAdministrator({ returnTo: routes.settings.index.href() })],
    async handler(context) {
      await finishConnection(context, {
        account,
        area: ACCOUNT_AREA,
        at: now(),
        by: context.auth.identity.email,
        connectedToast: connectedToast(account.expectedEmail),
        consent,
        scopes: APP_ACCOUNT_SCOPES,
      })
      return backToAccounts()
    },
  })
}
