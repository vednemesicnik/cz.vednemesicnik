import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import { forgetSignInEnd, readSignInEnd } from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { appPages, formPagePath } from '@vednemesicnik/server-kit/sign-in/form-page.ts'

import {
  PERSON_SESSION_KEY,
  type SignedInUntilCookie,
  type StoredPerson,
} from '../auth/session.server.ts'
import type { AdministratorStore } from '../data/administrators.server.ts'
import type { PeopleStore } from '../data/people.server.ts'
import { now } from '../domain/time.ts'
import { routes } from '../routes.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

/** What the refusal of a request without a sign-in reads; `loadPerson()` sets it. */
export type SignInSetup = {
  /** Where the app is reached, which a form's page is checked against. */
  origin: string
  signedInUntil: SignedInUntilCookie
}

const SignIn = createContextKey<SignInSetup>()

/** Portál's pages, which a form refused for lack of a sign-in may come back to. */
const PAGES = appPages(routes)

/** The signed-in person, as every controller behind `requirePerson()` sees them. */
export type SignedInPerson = {
  displayName: string
  email: string
  /** Read from the database on every request, so a role taken away is gone at once. */
  isAdmin: boolean
}

/** The error toast of a change refused because its sender no longer administers (`20a`). */
export const ROLE_LOST_MESSAGE = 'Už nemáte oprávnění správce. Změna se neuložila.'

/**
 * Resolves the person from the session, with whether they administer read on every request
 * (`security.md` § Who sees what) and the name Google last gave.
 */
export function loadPerson(
  stores: { administrators: AdministratorStore; people: PeopleStore },
  setup: SignInSetup,
) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<SignedInPerson, StoredPerson>({
        invalidate(session) {
          session.unset(PERSON_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(PERSON_SESSION_KEY) as StoredPerson | undefined) ?? null,
        async verify(stored) {
          let [displayName, isAdmin] = await Promise.all([
            stores.people.displayName(stored.email),
            stores.administrators.isAdministrator(stored.email),
          ])
          return { displayName: displayName ?? stored.displayName, email: stored.email, isAdmin }
        },
      }),
    ],
  })

  /* Into the context, because the refusal that reads it is built by every controller's
     `requirePerson()` and by `csrf()`, which are never handed the configuration. */
  let withSetup: Middleware<any> = (context, next) => {
    context.set(SignIn, setup)
    return middleware(context, next)
  }
  return withSetup as typeof middleware
}

/** What the sign-in's answers read of a request's context, whatever its params and entries. */
type SignInContext = Pick<RequestContext, 'get' | 'method' | 'request' | 'url'>

/**
 * Where a refused request should come back to after signing in. A page asked for with `GET` is
 * itself; a form sent with `POST` cannot be repeated by a redirect, so it is the page the form was
 * on when the kit's `formPagePath` vouches for it; otherwise `/`.
 */
function returnPath(context: SignInContext, origin: string): string {
  if (context.method === 'GET' || context.method === 'HEAD') {
    return context.url.pathname + context.url.search
  }
  return formPagePath(context.request, origin, PAGES) ?? routes.home.href()
}

/**
 * The answer to a request that needs a signed-in person and has none: the sign-in page, with where
 * it was headed and `expired` when the sign-in ran out. `csrf()` gives the same answer to a form
 * whose session expired with its token.
 *
 * A marker still ahead means the session ended early: nothing is said, and the marker goes too,
 * so its time passing later is not taken for an expiry. Either way it is said or kept quiet once.
 */
export async function signInRedirect(context: SignInContext): Promise<Response> {
  let setup = context.get(SignIn)
  if (setup === undefined) throw new Error('signInRedirect() runs behind loadPerson()')
  let { origin, signedInUntil } = setup
  let params = new URLSearchParams({ redirectTo: returnPath(context, origin) })

  let end = await readSignInEnd(signedInUntil, context.request, now())
  if (end === 'expired') params.set('error', 'expired')

  let response = redirect(`${routes.signIn.href()}?${params}`, 303)
  if (end !== 'none') response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
  return response
}

/** Protects a page of the signed-in: anybody else goes to the sign-in page. */
export function requirePerson() {
  return requireAuth<SignedInPerson>({ onFailure: (context) => signInRedirect(context) })
}

/**
 * Protects Settings: anybody not signed in goes to the sign-in page. To a person who does not
 * administer, Settings does not exist: a page asked for answers 404 (`20a`), and a form they sent,
 * which they could have opened only while they still administered, goes to `/` with the error
 * toast.
 */
export function requireAdministrator() {
  let signedIn = requirePerson()
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, () => {
      let state = context.get(Auth)
      let person = state?.ok === true ? (state.identity as SignedInPerson) : null
      if (person?.isAdmin === true) return next()
      if (context.method === 'GET' || context.method === 'HEAD') {
        return Promise.resolve(new Response('Not Found', { status: 404 }))
      }
      flashToast(context, { message: ROLE_LOST_MESSAGE, tone: 'error' })
      return Promise.resolve(redirect(routes.home.href(), 303))
    })
  return middleware
}
