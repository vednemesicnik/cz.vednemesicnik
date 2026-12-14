import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import { forgetSignInEnd, readSignInEnd } from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { appPages, formPagePath } from '@vednemesicnik/server-kit/sign-in/form-page.ts'

import {
  type SignedInUntilCookie,
  type StoredUser,
  USER_SESSION_KEY,
} from '../auth/session.server.ts'
import type { UserStore } from '../data/users.server.ts'
import { now } from '../domain/time.ts'
import { routes } from '../routes.ts'
import { flashToast } from '../ui/toast.server.ts'

/** What the refusal of a request without a sign-in reads; `loadUser()` sets it. */
export type SignInSetup = {
  /** Where the app is reached, which a form's page is checked against. */
  origin: string
  signedInUntil: SignedInUntilCookie
}

const SignIn = createContextKey<SignInSetup>()

/** Schůzky's pages, which a form refused for lack of a sign-in may come back to. */
const PAGES = appPages(routes)

/** The signed-in user, as every controller behind `requireUser()` sees them. */
export type SignedInUser = {
  displayName: string
  email: string
  id: number
  /** Read from the database on every request, so a role taken away is gone at once. */
  isAdmin: boolean
}

/** The error toast of a change refused because its sender is no longer an administrator (`16a`). */
export const ROLE_LOST_MESSAGE = 'Už nemáte oprávnění správce. Změna se neuložila.'

/**
 * Resolves the user from the session and reads their row on every request, so whether they
 * administer is current. A session whose user has no row loses its identity, and the request
 * goes on without one.
 */
export function loadUser(users: UserStore, setup: SignInSetup) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<SignedInUser, StoredUser>({
        invalidate(session) {
          session.unset(USER_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(USER_SESSION_KEY) as StoredUser | undefined) ?? null,
        async verify(stored) {
          let user = await users.find(stored.email)
          if (user === null) return null
          return {
            displayName: user.displayName ?? stored.displayName,
            email: user.email,
            id: user.id,
            isAdmin: user.isAdmin,
          }
        },
      }),
    ],
  })

  /* Into the context, because the refusal that reads it is built by every controller's
     `requireUser()` and by `csrf()`, which are never handed the configuration. */
  let withSetup: Middleware<any> = (context, next) => {
    context.set(SignIn, setup)
    return middleware(context, next)
  }
  return withSetup as typeof middleware
}

/**
 * Where a refused request should come back to after signing in. A page asked for with `GET` is
 * itself; a form sent with `POST` cannot be repeated by a redirect, so it is the page the form was
 * on, or the page above an action a refused form was drawn at, when the kit's `formPagePath`
 * vouches for it; otherwise `/`.
 */
function returnPath(context: SignInContext, origin: string): string {
  if (context.method === 'GET' || context.method === 'HEAD') {
    return context.url.pathname + context.url.search
  }
  return formPagePath(context.request, origin, PAGES) ?? routes.home.href()
}

/** What the sign-in's answers read of a request's context, whatever its params and entries. */
type SignInContext = Pick<RequestContext, 'get' | 'method' | 'request' | 'url'>

/**
 * The answer to a request that needs a signed-in user and has none: the sign-in page, with where
 * it was headed and `expired` when the sign-in ran out. `csrf()` gives the same answer to a form
 * whose session expired with its token.
 *
 * A marker still ahead means the session ended early: nothing is said, and the marker goes too,
 * so its time passing later is not taken for an expiry. Either way it is said or kept quiet once.
 *
 * @param returnTo Where to come back to instead of the request's own path: a path that carries a
 *   token (a confirmation link, `17f`) must not reach the sign-in's query.
 */
export async function signInRedirect(context: SignInContext, returnTo?: string): Promise<Response> {
  let setup = context.get(SignIn)
  if (setup === undefined) throw new Error('signInRedirect() runs behind loadUser()')
  let { origin, signedInUntil } = setup
  let params = new URLSearchParams({ redirectTo: returnTo ?? returnPath(context, origin) })

  let end = await readSignInEnd(signedInUntil, context.request, now())
  if (end === 'expired') params.set('error', 'expired')

  let response = redirect(`${routes.signIn.href()}?${params}`, 303)
  if (end !== 'none') response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
  return response
}

/** Whether this browser's sign-in ran out on its own, which `signInRedirect` then says once. */
export async function hasSignInExpired(context: SignInContext): Promise<boolean> {
  let setup = context.get(SignIn)
  if (setup === undefined) return false
  return (await readSignInEnd(setup.signedInUntil, context.request, now())) === 'expired'
}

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
      let state = context.get(Auth)
      let user = state?.ok === true ? (state.identity as SignedInUser) : null
      if (user?.isAdmin === true) return next()
      if (context.method !== 'GET' && context.method !== 'HEAD') {
        flashToast(context, { message: ROLE_LOST_MESSAGE, tone: 'error' })
      }
      return Promise.resolve(redirect(routes.home.href(), 303))
    })
  return middleware
}
