import {
  type AppAccount,
  finishConnection,
} from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { createAction } from 'remix/router'

import { ACCOUNT_AREA } from '../../../../data/app-account.server.ts'
import { APP_ACCOUNT_SCOPES, connectedToast } from '../../../../domain/app-account.ts'
import { now } from '../../../../domain/time.ts'
import { requireDecider } from '../../../../middleware/auth.server.ts'
import { routes } from '../../../../routes.ts'
import { backToAccount } from './back-to-account.ts'

/** The return from Google's consent (`20z`), back to the card, which says how it went. */
export function createFinishConnectionAction(account: AppAccount, consent: AccountConsent) {
  return createAction(routes.admin.settings.account.callback, {
    /* A sign-in that ended comes back to Settings, not here: Google's code is spent once used, and
       a second visit could only fail. */
    middleware: [requireDecider({ returnTo: routes.admin.settings.index.href() })],
    async handler(context) {
      let { access, email } = context.auth.identity
      if (!access.isAdministrator) return new Response('Not Found', { status: 404 })
      await finishConnection(context, {
        account,
        area: ACCOUNT_AREA,
        at: now(),
        by: email,
        connectedToast: connectedToast(account.expectedEmail),
        consent,
        scopes: APP_ACCOUNT_SCOPES,
      })
      return backToAccount()
    },
  })
}
