import {
  type AppAccount,
  finishConnection,
  startConnection,
} from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import { ACCOUNT_AREA } from '../../../../data/app-account.server.ts'
import { APP_ACCOUNT_SCOPES, connectedToast } from '../../../../domain/app-account.ts'
import { now } from '../../../../domain/time.ts'
import { requireDecider } from '../../../../middleware/auth.server.ts'
import { routes } from '../../../../routes.ts'

const NOT_FOUND = () => new Response('Not Found', { status: 404 })

/** Back to the card, which says how it went. */
function backToAccount(): Response {
  return redirect(`${routes.admin.settings.index.href()}#accounts`, 303)
}

/**
 * Connecting the account an admission is filed as (`20z`), the way to Google and back: the
 * administrator's alone, as all of Settings is.
 */
export default function createAccountController(account: AppAccount, consent: AccountConsent) {
  return createController(routes.admin.settings.account, {
    actions: {
      connect: {
        middleware: [requireDecider()],
        async handler(context) {
          if (!context.auth.identity.access.isAdministrator) return NOT_FOUND()
          return (await startConnection(context, consent)) ?? backToAccount()
        },
      },

      callback: {
        /* A sign-in that ended comes back to Settings, not here: Google's code is spent once used,
           and a second visit could only fail. */
        middleware: [requireDecider({ returnTo: routes.admin.settings.index.href() })],
        async handler(context) {
          let { access, email } = context.auth.identity
          if (!access.isAdministrator) return NOT_FOUND()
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
      },
    },
  })
}
