import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import type { RequestContext } from 'remix/router'
import { redirect } from 'remix/response/redirect'
import { appPages } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import {
  createSignInRedirect,
  type SignInSetup,
} from '@vednemesicnik/server-kit/sign-in/sign-in-redirect.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { ROLE_LOST_MESSAGE } from '@vednemesicnik/server-kit/settings-change.server.ts'

import { type StoredUser, USER_SESSION_KEY } from '../auth/session.server.ts'
import { routes } from '../routes.ts'

export type { SignInSetup }

/**
 * The refusal of a request without a sign-in: a silent sign-in through Google, else Schůzky's
 * sign-in page, and `/` for a refused form no page of the app vouches for.
 */
const refusal = createSignInRedirect({
  fallbackPath: routes.home.href(),
  googleStartPath: routes.google.start.href(),
  pages: appPages(routes),
  signInPath: routes.signIn.href(),
})

/** The signed-in user, as every controller behind `requireUser()` sees them. */
export type SignedInUser = {
  displayName: string
  email: string
  id: string
  /** Read from the database on every request, so a role taken away is gone at once. */
  isAdmin: boolean
}

/**
 * Resolves the user from the session, with their row of `people` and whether they administer, both
 * read on every request. A session whose user has no row loses its identity, and the request
 * goes on without one.
 */
export function loadUser(
  stores: { administrators: AdministratorStore; people: PeopleStore },
  setup: SignInSetup,
) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<SignedInUser, StoredUser>({
        invalidate(session) {
          session.unset(USER_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(USER_SESSION_KEY) as StoredUser | undefined) ?? null,
        async verify(stored) {
          let [person, isAdmin] = await Promise.all([
            stores.people.find(stored.email),
            stores.administrators.isAdministrator(stored.email),
          ])
          if (person === null) return null
          let { displayName, email, id } = person
          return { displayName: displayName ?? stored.displayName, email, id, isAdmin }
        },
      }),
    ],
  })

  return refusal.withSignInSetup(setup, middleware)
}

/**
 * The answer to a request that needs a signed-in user and has none: a silent sign-in through
 * Google that comes back where it was headed, or the sign-in page with `expired` when the sign-in
 * ran out.
 *
 * @param returnTo Where to come back to instead of the request's own path: a path that carries a
 *   token (a confirmation link, `17f`) must not reach the sign-in's query.
 */
export const signInRedirect = refusal.signInRedirect

/** Whether this browser's sign-in ran out on its own, which `signInRedirect` then says once. */
export const hasSignInExpired = refusal.hasSignInExpired

/**
 * Protects a page of the signed-in: anybody else goes to the sign-in page.
 *
 * @param options.returnTo Where the sign-in comes back to instead of the request's own path.
 */
export function requireUser({ returnTo }: { returnTo?: string } = {}) {
  return requireAuth<SignedInUser>({ onFailure: (context) => signInRedirect(context, returnTo) })
}

/**
 * Protects what a page asks for by itself while it stands open: anybody not signed in gets a plain
 * 401. A redirect would have `signInRedirect` say that the sign-in ran out to nobody, and the form
 * sent next would no longer say it.
 */
export function requireUserInBackground() {
  return requireAuth<SignedInUser>({ onFailure: () => unauthorized() })
}

/** The answer to a page's own request without a sign-in. */
export function unauthorized(): Response {
  return new Response('Unauthorized', { status: 401 })
}

/** Whether the request is an administrator's; read under `loadUser()`. */
export function isAdministrator(context: Pick<RequestContext, 'get'>): boolean {
  let state = context.get(Auth)
  return state?.ok === true && (state.identity as SignedInUser).isAdmin
}

/**
 * Protects Settings: anybody not signed in goes to the sign-in page, and a user who does not
 * administer goes to `/`, where nothing is said for a page asked for and a form they sent is
 * refused with the error toast (`16a`): Settings is not theirs to see, so there is no page to
 * stay on.
 *
 * @param options.returnTo Where the sign-in comes back to instead of the request's own path.
 */
export function requireAdministrator(options: { returnTo?: string } = {}) {
  let signedIn = requireUser(options)
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, () => {
      if (isAdministrator(context)) return next()
      if (context.method !== 'GET' && context.method !== 'HEAD') {
        flashToast(context, { message: ROLE_LOST_MESSAGE, tone: 'error' })
      }
      return Promise.resolve(redirect(routes.home.href(), 303))
    })
  return middleware
}
