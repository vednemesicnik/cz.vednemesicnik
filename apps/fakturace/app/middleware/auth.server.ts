import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { createContextKey, type RequestContext } from 'remix/router'
import { Session } from 'remix/session'
import { appPages } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import {
  createSignInRedirect,
  type SignInSetup,
} from '@vednemesicnik/server-kit/sign-in/sign-in-redirect.server.ts'

import type { AccessRefusal, AccessRule } from '../auth/access.server.ts'
import {
  EDITOR_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  type StoredEditor,
} from '../auth/session.server.ts'
import type { PeopleStore } from '../data/people.server.ts'
import type { PersonId } from '../domain/person.ts'
import { routes } from '../routes.ts'

/**
 * The refusal of a request without a sign-in: a silent sign-in through Google, else the sign-in
 * page, and the invoices for a refused form no page of the app vouches for.
 */
const refusal = createSignInRedirect({
  fallbackPath: routes.invoices.index.href(),
  googleStartPath: routes.auth.google.start.href(),
  pages: appPages(routes),
  signInPath: routes.auth.signIn.href(),
})

/** The signed-in person, as every controller behind `requireEditor()` sees them. */
export type Editor = {
  displayName: string
  email: string
  /** The person's row, which holds their signature and which a document they issue names. */
  id: PersonId
}

/** Why the group let the signed-in person of this request no further. */
const AccessLoss = createContextKey<AccessRefusal | null>(null)

/**
 * Resolves the editor from the session, and asks on every request whether they are still in the
 * group (`security.md` § Who gets in).
 *
 * - **Not in it**: the identity leaves the session, and the address stays for the sentence of the
 *   sign-in page.
 * - **Nobody knows**: the request is refused and the session is left as it is, so the next one asks
 *   again; an outage of the membership service signs nobody out.
 *
 * A session whose person has no row is a session of nobody.
 */
export function loadEditor(
  { access, people }: { access: AccessRule; people: Pick<PeopleStore, 'findPersonByEmail'> },
  setup: SignInSetup,
) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<Editor, StoredEditor>({
        invalidate(session, context) {
          if (context.get(AccessLoss) !== 'unavailable') session.unset(EDITOR_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(EDITOR_SESSION_KEY) as StoredEditor | undefined) ?? null,
        async verify({ email }, context) {
          let decision = await access.decide(email)
          if (!decision.allowed) {
            context.set(AccessLoss, decision.reason)
            if (decision.reason === 'notlisted') {
              context.get(Session)?.set(REFUSED_EMAIL_SESSION_KEY, email)
            }
            return null
          }

          let person = await people.findPersonByEmail(email)
          return person === null ? null : { displayName: person.displayName, email, id: person.id }
        },
      }),
    ],
  })

  return refusal.withSignInSetup(setup, middleware)
}

/**
 * The answer to a request that needs an editor and has none: the sign-in page with the reason when
 * the group let a signed-in person no further, otherwise a silent sign-in through Google that comes
 * back where it was headed, or the sign-in page with `expired` when the sign-in ran out.
 */
export function signInRedirect(context: RequestContext): Promise<Response> {
  let loss = context.get(AccessLoss)
  return loss === null
    ? refusal.signInRedirect(context)
    : refusal.refusedRedirect(context, loss, { isSignInKept: loss === 'unavailable' })
}

/** Protects a controller: anybody who is not an editor goes to sign in. */
export function requireEditor() {
  return requireAuth<Editor>({ onFailure: (context) => signInRedirect(context) })
}

/**
 * The answer to a form whose CSRF token did not hold: a bare 403 for somebody signed in, and the
 * sign-in page for anybody else, whose token went with the session.
 */
export function refusedForm(context: RequestContext): Response | Promise<Response> {
  if (context.get(Auth)?.ok === true) return new Response('Forbidden', { status: 403 })
  return signInRedirect(context)
}
