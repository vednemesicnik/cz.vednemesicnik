import { connectAccount } from '@vednemesicnik/server-kit/app-account/connect.server.ts'
import { flashConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import { failedFinishLine } from '@vednemesicnik/server-kit/sign-in/google.server.ts'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { AccountConsent } from '../../../app-account/consent.server.ts'
import { ACCOUNT_AREA } from '../../../data/app-account.server.ts'
import { APP_ACCOUNT_SCOPES, connectedToast } from '../../../domain/app-account.ts'
import { now } from '../../../domain/time.ts'
import type { AppAccount } from '../../../middleware/app-account.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToAccounts } from './back-to-accounts.ts'

function logUnfinished(reason: string): void {
  console.error(`[${ACCOUNT_AREA}] connecting the account did not finish: ${reason}`)
}

/**
 * The return from Google's consent (`16c`). Only the one expected account with every permission is
 * stored; a refusal writes nothing, so the account stays as it was, connected or not. How it went
 * is left in the session and never in the address, because it can name the refused account.
 *
 * This is not a sign-in: the administrator's own session goes on as it is.
 */
export function createFinishConnectionAction(account: AppAccount, consent: AccountConsent) {
  return createAction(routes.settings.account.callback, {
    /* An expired sign-in comes back to Settings, not here: Google's code is spent once used, and a
       second visit could only fail. */
    middleware: [requireAdministrator({ returnTo: routes.settings.index.href() })],
    async handler(context) {
      let session = context.get(Session)

      let answer = await consent.finish(context)
      if (!answer.ok) {
        logUnfinished(failedFinishLine(answer.error))
        /* A cancelled consent grants nothing, so it reads as a permission that is missing. */
        flashConnectionRefusal(session, { reason: answer.isCancelled ? 'missing-scope' : 'failed' })
        return backToAccounts()
      }

      let { returned } = answer
      let decision = await connectAccount(account.store, returned, {
        at: now(),
        by: context.auth.identity.email,
        expectedEmail: account.expectedEmail,
        scopes: APP_ACCOUNT_SCOPES,
      })
      if (decision.ok) {
        flashToast(context, { message: connectedToast(account.expectedEmail), tone: 'neutral' })
        return backToAccounts()
      }

      if (decision.reason === 'missing-scope') {
        /* The page has one sentence for all of them; which one it was is only here. */
        let missing = APP_ACCOUNT_SCOPES.filter((scope) => !returned.scopes.includes(scope))
        logUnfinished(`Google did not grant ${missing.join(', ')}`)
      }
      if (decision.reason === 'failed') {
        logUnfinished('Google sent no refresh token, or an address it does not vouch for')
      }
      let { ok: _ok, ...refusal } = decision
      flashConnectionRefusal(session, refusal)
      return backToAccounts()
    },
  })
}
