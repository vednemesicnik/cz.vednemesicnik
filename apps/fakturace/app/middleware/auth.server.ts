import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { createContextKey, type RequestContext } from 'remix/router'
import { Session } from 'remix/session'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { appPages } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import {
  createSignInRedirect,
  type SignInSetup,
} from '@vednemesicnik/server-kit/sign-in/sign-in-redirect.server.ts'

import type { AccessRule } from '../auth/access.server.ts'
import {
  EDITOR_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  type StoredEditor,
} from '../auth/session.server.ts'
import { type AccessRefusal, refusalOf } from '../auth/sign-in.ts'
import type { Standing } from '../auth/standing.ts'
import type { PeopleStore } from '../data/people.server.ts'
import type { PersonId } from '../domain/person.ts'
import { rememberSettingsReader } from '../error-way.ts'
import { routes } from '../routes.ts'

/** Whether a path is a page of the app, which a refused form may lead back to. */
export const isPage = appPages(routes)

/**
 * The refusal of a request without a sign-in: a silent sign-in through Google, else the sign-in
 * page, and `/` for a refused form no page of the app vouches for.
 */
const refusal = createSignInRedirect({
  fallbackPath: routes.home.href(),
  googleStartPath: routes.auth.google.start.href(),
  pages: isPage,
  signInPath: routes.auth.signIn.href(),
})

/** The signed-in person, as every controller behind a guard sees them. */
export type Editor = {
  displayName: string
  email: string
  /** The person's row, which holds their signature and which a document they issue names. */
  id: PersonId
  /** Read from the database on every request, so a role taken away is gone at once. */
  isAdministrator: boolean
  /** Anything but `member` only on an administrator, who opens Settings and nothing else. */
  standing: Standing
}

/** Why the groups let the signed-in person of this request no further. */
const AccessLoss = createContextKey<AccessRefusal | null>(null)

type EditorSources = {
  access: AccessRule
  administrators: Pick<AdministratorStore, 'isAdministrator'>
  people: Pick<PeopleStore, 'findPersonByEmail'>
}

/**
 * Resolves the editor from the session, and asks on every request whether they are still in one of
 * the listed groups and whether they administer (`security.md` § Who gets in). An administrator
 * stays signed in whatever the groups say. Anybody else:
 *
 * - **In none of them**: the identity leaves the session, and the address stays for the sentence of
 *   the sign-in page.
 * - **Nobody knows**: the request is refused and the session is left as it is, so the next one asks
 *   again; an outage of the membership service signs nobody out.
 *
 * A session whose person has no row is a session of nobody.
 */
export function loadEditor({ access, administrators, people }: EditorSources, setup: SignInSetup) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<Editor, StoredEditor>({
        invalidate(session, context) {
          if (context.get(AccessLoss) !== 'unavailable') session.unset(EDITOR_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(EDITOR_SESSION_KEY) as StoredEditor | undefined) ?? null,
        async verify({ email }, context) {
          let [{ standing }, isAdministrator] = await Promise.all([
            access.decide(email),
            administrators.isAdministrator(email),
          ])
          if (standing !== 'member' && !isAdministrator) {
            context.set(AccessLoss, refusalOf(standing))
            if (standing === 'outside') context.get(Session)?.set(REFUSED_EMAIL_SESSION_KEY, email)
            return null
          }

          let person = await people.findPersonByEmail(email)
          if (person === null) return null
          if (standing !== 'member') rememberSettingsReader(context.request)
          let { displayName, id } = person
          return { displayName, email, id, isAdministrator, standing }
        },
      }),
    ],
  })

  return refusal.withSignInSetup(setup, middleware)
}

/**
 * The answer to a request that needs an editor and has none: the sign-in page with the reason when
 * the groups let a signed-in person no further, otherwise a silent sign-in through Google that comes
 * back where it was headed, or the sign-in page with `expired` when the sign-in ran out.
 *
 * @param returnTo Where to come back to instead of the request's own path.
 */
export function signInRedirect(context: RequestContext, returnTo?: string): Promise<Response> {
  let loss = context.get(AccessLoss)
  return loss === null
    ? refusal.signInRedirect(context, returnTo)
    : refusal.refusedRedirect(context, loss, { isSignInKept: loss === 'unavailable' })
}

/**
 * Lets in whoever is signed in, and sends anybody else to sign in. What a page is about has a guard
 * of its own over this one: `requireMember()` and `requireAdministrator()`.
 *
 * @param options.returnTo Where the sign-in comes back to instead of the request's own path.
 */
export function requireEditor({ returnTo }: { returnTo?: string } = {}) {
  return requireAuth<Editor>({ onFailure: (context) => signInRedirect(context, returnTo) })
}

/** Whether the request is an administrator's; read under `loadEditor()`. */
export function isAdministrator(context: Pick<RequestContext, 'get'>): boolean {
  let state = context.get(Auth)
  return state?.ok === true && (state.identity as Editor).isAdministrator
}

/** The editor behind `requireEditor()`, for a guard that decides by who they are. */
export function signedInEditor(context: RequestContext): Editor {
  let state = context.get(Auth)
  if (state?.ok !== true) throw new Error('signedInEditor() runs behind requireEditor()')
  return state.identity as Editor
}

/**
 * The answer to a form whose CSRF token did not hold: a bare 403 for somebody signed in, and the
 * sign-in page for anybody else, whose token went with the session.
 */
export function refusedForm(context: RequestContext): Response | Promise<Response> {
  if (context.get(Auth)?.ok === true) return new Response('Forbidden', { status: 403 })
  return signInRedirect(context)
}
