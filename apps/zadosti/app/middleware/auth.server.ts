import { auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { appPages } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import {
  createSignInRedirect,
  type SignInSetup,
} from '@vednemesicnik/server-kit/sign-in/sign-in-redirect.server.ts'

import { ADMINISTRATOR_SESSION_KEY, type StoredAdministrator } from '../auth/session.server.ts'
import type { AdministratorStore } from '../data/administrators.server.ts'
import { routes } from '../routes.ts'

export type { SignInSetup }

/**
 * The refusal of a request without a sign-in (`20t`): a silent sign-in through Google, else the
 * sign-in page under `/admin`, and the requests for a refused form no page of the administrators'
 * vouches for, so the action is dropped and the dialog opens again.
 */
const refusal = createSignInRedirect({
  fallbackPath: routes.admin.requests.index.href(),
  googleStartPath: routes.admin.google.start.href(),
  pages: appPages(routes),
  signInPath: routes.admin.signIn.href(),
  under: routes.admin.index.href(),
})

/** The signed-in administrator, as every controller behind `requireAdministrator()` sees them. */
export type SignedInAdministrator = {
  displayName: string
  email: string
  /** Who a correction or a decision names in the history. */
  id: string
}

/**
 * Resolves the administrator from the session and asks the list on every request (`20f`): an
 * address no longer listed loses the session's identity at once, and the request goes on
 * without one.
 */
export function loadAdministrator(administrators: AdministratorStore, setup: SignInSetup) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<SignedInAdministrator, StoredAdministrator>({
        invalidate(session) {
          session.unset(ADMINISTRATOR_SESSION_KEY)
        },
        name: 'session',
        read: (session) =>
          (session.get(ADMINISTRATOR_SESSION_KEY) as StoredAdministrator | undefined) ?? null,
        async verify(stored) {
          let listed = await administrators.find(stored.email)
          if (listed === null) return null
          return {
            displayName: listed.displayName ?? stored.displayName,
            email: listed.email,
            id: listed.id,
          }
        },
      }),
    ],
  })

  return refusal.withSignInSetup(setup, middleware)
}

/**
 * The answer to a request that needs a signed-in administrator and has none: a silent sign-in
 * through Google that comes back where it was headed, or the sign-in page with `expired` when the
 * sign-in ran out (`20t`). A marker still ahead means the administrator was replaced in the
 * deployment, whose sessions go with it: nothing is said.
 */
export const signInRedirect = refusal.signInRedirect

/** Protects a screen of the administrators: anybody else goes to the sign-in page. */
export function requireAdministrator() {
  return requireAuth<SignedInAdministrator>({ onFailure: (context) => signInRedirect(context) })
}
