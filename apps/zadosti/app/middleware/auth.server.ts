import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import type { RequestContext } from 'remix/router'
import { appPages } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import {
  createSignInRedirect,
  type SignInSetup,
} from '@vednemesicnik/server-kit/sign-in/sign-in-redirect.server.ts'

import { type Access, type AccessRule, signInStanding } from '../auth/access.server.ts'
import { PERSON_SESSION_KEY, type StoredPerson } from '../auth/session.server.ts'
import type { PersonStore } from '../data/people.server.ts'
import { now } from '../domain/time.ts'
import { routes } from '../routes.ts'

export type { SignInSetup }

/**
 * The refusal of a request without a sign-in (`20t`): a silent sign-in through Google, else the
 * sign-in page, and the requests for a refused form no page of the app vouches for, so the action
 * is dropped and the dialog opens again. The sign-in covers the whole app; the public forms and
 * the API never reach it (`sessionless.server.ts`).
 */
const refusal = createSignInRedirect({
  fallbackPath: routes.admin.requests.index.href(),
  googleStartPath: routes.admin.google.start.href(),
  pages: appPages(routes),
  signInPath: routes.admin.signIn.href(),
})

/** The query _Zkusit znovu_ adds, which asks again about a group whose answer was unknown (`20y`). */
export const RETRY_PARAM = 'retry'

/** The signed-in person, as every controller behind `requireDecider()` sees them. */
export type SignedInPerson = {
  /** Which kinds they decide, read on this request (`app/auth/access.server.ts`). */
  access: Access
  displayName: string
  email: string
  /** Who a correction, a decision or a change of a group names. */
  id: string
}

/**
 * Resolves the person from the session and asks the access rule on every request (`20f`): the
 * administrator `ADMIN_EMAIL` no longer names, or a member who left every group, loses the
 * session's identity at once, and the request goes on without one. Somebody whose groups cannot
 * be asked now stays signed in and sees nothing of those kinds.
 */
export function loadPerson(
  dependencies: { access: AccessRule; people: PersonStore },
  setup: SignInSetup,
) {
  let { access, people } = dependencies
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<SignedInPerson, StoredPerson>({
        invalidate(session) {
          session.unset(PERSON_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(PERSON_SESSION_KEY) as StoredPerson | undefined) ?? null,
        async verify(stored, context) {
          let retry = context.url.searchParams.get(RETRY_PARAM) === '1'
          let found = await access.accessOf(stored.email, { retry })
          if (signInStanding(found) === 'not-admin') return null
          let person =
            (await people.find(stored.email)) ??
            (await people.record(stored.email, stored.displayName, now()))
          return {
            access: found,
            displayName: person.displayName ?? stored.displayName,
            email: person.email,
            id: person.id,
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
 * sign-in ran out (`20t`). A marker still ahead means the person lost their access (the
 * administrator replaced in the deployment, a member out of every group): nothing is said.
 */
export const signInRedirect = refusal.signInRedirect

/**
 * The answer to a form without its CSRF token. One sent after the sign-in ended has lost the token
 * with it: somebody no longer signed in is sent to sign in again rather than shown a bare 403.
 */
export function refuseForm(context: RequestContext) {
  return context.get(Auth)?.ok === true
    ? new Response('Forbidden', { status: 403 })
    : signInRedirect(context)
}

/**
 * Protects a screen of the administration: anybody not signed in goes to the sign-in page. What
 * a person may see on it is the controller's to check against `access`.
 *
 * @param options.returnTo Where the sign-in comes back to instead of the request's own path.
 */
export function requireDecider({ returnTo }: { returnTo?: string } = {}) {
  return requireAuth<SignedInPerson>({ onFailure: (context) => signInRedirect(context, returnTo) })
}

/** Whether the request is the administrator's; read under `loadPerson()`. */
export function isAdministrator(context: Pick<RequestContext, 'get'>): boolean {
  let state = context.get(Auth)
  return state?.ok === true && (state.identity as SignedInPerson).access.isAdministrator
}
