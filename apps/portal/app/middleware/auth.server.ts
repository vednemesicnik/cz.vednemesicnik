import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { appPages } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import {
  createSignInRedirect,
  type SignInSetup,
} from '@vednemesicnik/server-kit/sign-in/sign-in-redirect.server.ts'

import { PERSON_SESSION_KEY, type StoredPerson } from '../auth/session.server.ts'
import type { AdministratorStore } from '../data/administrators.server.ts'
import type { PeopleStore } from '../data/people.server.ts'
import { routes } from '../routes.ts'

export type { SignInSetup }

/**
 * The refusal of a request without a sign-in: Portál's sign-in page, and `/` for a refused form
 * no page of the app vouches for.
 */
const refusal = createSignInRedirect({
  fallbackPath: routes.home.href(),
  pages: appPages(routes),
  signInPath: routes.signIn.href(),
})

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

  return refusal.withSignInSetup(setup, middleware)
}

/**
 * The answer to a request that needs a signed-in person and has none: the sign-in page, with where
 * it was headed and `expired` when the sign-in ran out. `csrf()` gives the same answer to a form
 * whose session expired with its token.
 */
export const signInRedirect = refusal.signInRedirect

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
