import { auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import type { RequestContext } from 'remix/router'

import { ADMINISTRATOR_SESSION_KEY, type StoredAdministrator } from '../auth/session.server.ts'
import type { AdministratorStore } from '../data/administrators.server.ts'
import { routes } from '../routes.ts'

/** The signed-in administrator, as every controller behind `requireAdministrator()` sees them. */
export type SignedInAdministrator = {
  displayName: string
  email: string
  /** Who a correction or a decision names in the history. */
  id: number
}

/**
 * Resolves the administrator from the session and asks the list on every request (`20f`): an
 * address no longer listed loses the session's identity at once, and the request goes on
 * without one.
 */
export function loadAdministrator(administrators: AdministratorStore) {
  return auth({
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
}

/**
 * The answer to a request that needs a signed-in administrator and has none: the sign-in page,
 * with where a page asked for with `GET` was headed. A form sent with `POST` cannot be repeated
 * by a redirect, so it comes back to the administrators' first page.
 */
export function signInRedirect(context: RequestContext): Response {
  let isRead = context.method === 'GET' || context.method === 'HEAD'
  let returnTo = isRead
    ? context.url.pathname + context.url.search
    : routes.admin.requests.index.href()
  let params = new URLSearchParams({ redirectTo: returnTo })
  return redirect(`${routes.admin.signIn.href()}?${params}`, 303)
}

/** Protects a screen of the administrators: anybody else goes to the sign-in page. */
export function requireAdministrator() {
  return requireAuth<SignedInAdministrator>({ onFailure: signInRedirect })
}
