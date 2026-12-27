import { finishExternalAuth, startExternalAuth } from 'remix/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import {
  connectAccount,
  type ConnectionReturn,
  createAccountProvider,
} from '@vednemesicnik/server-kit/app-account/connect.server.ts'
import { flashConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import { connectedToast } from '@vednemesicnik/server-kit/app-account/connection-words.ts'
import { failedFinishLine } from '@vednemesicnik/server-kit/sign-in/google.server.ts'

import type { GoogleCredentials } from '../../../auth/environment.server.ts'
import type { SignedInUntilCookie } from '../../../auth/session.server.ts'
import { DRIVE_SCOPE } from '../../../domain/drive-account.ts'
import { now } from '../../../domain/time.ts'
import { Access } from '../../../middleware/access.server.ts'
import { type Person, requireEditor } from '../../../middleware/auth.server.ts'
import { DriveAccount, type DriveAccountContext } from '../../../middleware/drive-account.server.ts'
import { flashToast } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'

/** The OAuth client and the origin Google sends the browser back to. */
export type DriveAccountClient = { credentials: GoogleCredentials | null; origin: string }

function backToAccounts(): Response {
  return redirect(`${routes.settings.index.href()}#accounts`, 303)
}

/**
 * What `completeDriveConnection` reads off the request. Loose, because the controller's context
 * carries the auth entry its middleware adds and `AppContext` does not; the values are read back
 * by their keys.
 */
type ConnectContext = { get(key: unknown): unknown }

/**
 * What happens once Google answered; exported so it is tested without Google.
 *
 * A refusal writes nothing: the account stays as it was, connected or not (`14h`). The editor's
 * own sign-in is never touched — this is not a sign-in, and `completeAuth()` would rotate it.
 */
export async function completeDriveConnection(
  context: ConnectContext,
  editor: Person,
  returned: ConnectionReturn,
): Promise<Response> {
  let { expectedEmail, store } = context.get(DriveAccount) as DriveAccountContext
  let session = context.get(Session) as Session

  let decision = await connectAccount(store, returned, {
    at: now(),
    by: editor.email,
    expectedEmail,
    scopes: [DRIVE_SCOPE],
  })
  if (decision.ok) {
    flashToast({ get: () => session }, connectedToast(expectedEmail))
  } else {
    let { ok: _ok, ...refusal } = decision
    flashConnectionRefusal(session, refusal)
  }
  return backToAccounts()
}

export default function createDriveAccountController(
  signedInUntil: SignedInUntilCookie,
  client: DriveAccountClient,
) {
  let provider = createAccountProvider({
    ...client,
    callbackPath: routes.settings.account.callback.href(),
    scopes: [DRIVE_SCOPE],
  })

  return createController(routes.settings.account, {
    /* An expired sign-in comes back to Settings, not to the callback: its code is spent once
       used, and a second visit could only fail. */
    middleware: [requireEditor(signedInUntil, routes.settings.index.href())],
    actions: {
      async connect(context) {
        let google = provider(context.get(Access).domain, context.get(DriveAccount).expectedEmail)
        if (google === null) {
          flashConnectionRefusal(context.get(Session), { reason: 'failed' })
          return backToAccounts()
        }

        return await startExternalAuth(google, context, { returnTo: null })
      },

      async callback(context) {
        let google = provider(context.get(Access).domain, context.get(DriveAccount).expectedEmail)
        if (google === null) {
          flashConnectionRefusal(context.get(Session), { reason: 'failed' })
          return backToAccounts()
        }

        let finished
        try {
          finished = await finishExternalAuth(google, context)
        } catch (error) {
          /* A cancelled consent comes back as `error=access_denied` and grants nothing, so it is
             told like a missing Drive permission (`14h`). The rest — an expired transaction,
             Google being down — can only be tried again. */
          console.error(`[drive] connecting the account did not finish: ${failedFinishLine(error)}`)
          let isCancelled = context.url.searchParams.get('error') === 'access_denied'
          flashConnectionRefusal(context.get(Session), {
            reason: isCancelled ? 'missing-scope' : 'failed',
          })
          return backToAccounts()
        }

        return completeDriveConnection(context, context.auth.identity, {
          claims: finished.result.profile as unknown as Record<string, unknown>,
          refreshToken: finished.result.tokens.refreshToken,
          scopes: finished.result.tokens.scope ?? [],
        })
      },
    },
  })
}
