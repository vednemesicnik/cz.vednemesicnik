import { Auth, auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import { Session } from 'remix/session'
import { forgetSignInEnd, readSignInEnd } from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { appPages, formPagePath } from '@vednemesicnik/server-kit/sign-in/form-page.ts'
import { silentStartPath } from '@vednemesicnik/server-kit/sign-in/silent-sign-in.ts'

import { type AccessRefusal, decideAccess } from '../auth/access.server.ts'
import type { AccessRechecks } from '../auth/access-rechecks.server.ts'
import {
  EDITOR_SESSION_KEY,
  RECHECK_AHEAD_MS,
  REFUSED_EMAIL_SESSION_KEY,
  type SignedInUntilCookie,
  type StoredEditor,
  storedPerson,
} from '../auth/session.server.ts'
import { routes } from '../routes.ts'
import { renderEditorsOnly } from '../actions/proofreading/editors-only-page.tsx'
import { Access } from './access.server.ts'

/** The signed-in person, as every controller behind `requireEditor()` or `requireProofreading()` sees them. */
export type Person = {
  displayName: string
  email: string
  /**
   * Read from the access list on every request rather than kept in the session, so a role
   * taken away counts from the very next request (`14b`).
   */
  isAdmin: boolean
  /** In Přístup: every screen of the editors-in-chief. Re-checked every ten minutes. */
  isEditor: boolean
  /** The proofreaders' address or a member of it: the page Korektura (`10d`). Re-checked as above. */
  isProofreader: boolean
}

/** Publikace's pages, which a form refused for lack of a sign-in may come back to. */
const PAGES = appPages(routes)

/** Why this request lost its sign-in, when the ten-minute check just said no or "don't know". */
const AccessLoss = createContextKey<AccessRefusal | null>(null)

/** Where the app is reached, which a sign-in comes back to; `loadAuth()` sets it. */
const SignInOrigin = createContextKey<string>()

/**
 * Resolves the person from the session. Once the last answer about access is five minutes old, a
 * request asks again in the background and goes on with the roles it has; once it is ten minutes
 * old, or one minute when it rested on a service that did not reply, the request asks and waits.
 * A newer answer from the background is taken first, into the session the ordinary way.
 *
 * - **No** (`notlisted`, `domain`): the identity leaves the session, and the address stays for
 *   the sign-in page's sentence.
 * - **Don't know** (`unavailable`): the request is refused but the session is left as it is,
 *   so the next request asks again; a blip in the membership service never signs anybody out.
 */
export function loadAuth({ origin, rechecks }: { origin: string; rechecks: AccessRechecks }) {
  let middleware = auth({
    schemes: [
      createSessionAuthScheme<Person, StoredEditor>({
        invalidate(session, context) {
          if (context.get(AccessLoss) === 'unavailable') return
          session.unset(EDITOR_SESSION_KEY)
        },
        name: 'session',
        read: (session) => (session.get(EDITOR_SESSION_KEY) as StoredEditor | undefined) ?? null,
        async verify(stored, context) {
          let access = context.get(Access)
          if (access === undefined) throw new Error('loadAccess() must run before loadAuth().')
          let ask = () =>
            decideAccess(
              {
                email: stored.email,
                // Settled at sign-in; this asks about the list and the groups again.
                emailVerified: true,
                hostedDomain: stored.email.split('@')[1] ?? null,
                name: stored.displayName,
              },
              access,
            )
          let refuse = (decision: { email: string; reason: AccessRefusal }) => {
            context.set(AccessLoss, decision.reason)
            if (decision.reason !== 'unavailable') {
              context.get(Session)?.set(REFUSED_EMAIL_SESSION_KEY, decision.email)
            }
            return null
          }

          let current = stored
          let background = rechecks.newer(stored.email, stored.decidedAt ?? 0)
          if (background !== null) {
            if (!background.allowed) return refuse(background)
            current = background.stored
            context.get(Session)?.set(EDITOR_SESSION_KEY, current)
          }

          let now = Date.now()
          let hasRoles = current.isEditor !== undefined && current.isProofreader !== undefined
          if (current.authorizedUntil <= now || !hasRoles) {
            let decision = await ask()
            if (!decision.allowed) return refuse(decision)
            current = storedPerson(decision, now)
            context.get(Session)?.set(EDITOR_SESSION_KEY, current)
          } else if (
            current.decidedAt !== undefined &&
            current.decidedAt + RECHECK_AHEAD_MS <= now
          ) {
            rechecks.start(stored.email, ask)
          }

          let isEditor = current.isEditor === true
          let account = isEditor ? await access.directory.findAccount(stored.email) : null
          return {
            displayName: current.displayName,
            email: stored.email,
            isAdmin: account?.isAdmin ?? false,
            isEditor,
            isProofreader: current.isProofreader === true,
          }
        },
      }),
    ],
  })

  /* Into the context, because the refusal that reads it is built by every controller's
     `requireEditor()`, which is never handed the configuration. */
  let withOrigin: Middleware<any> = (context, next) => {
    context.set(SignInOrigin, origin)
    return middleware(context, next)
  }
  return withOrigin as typeof middleware
}

/**
 * Where a refused request should come back to after signing in.
 *
 * A page asked for with `GET` is itself. A form sent with `POST` cannot be repeated by a
 * redirect, so it is the page the form was on (`10a`, `expired`: the action is dropped, the page
 * is not), or the page above an action a refused form was drawn at, when the kit's
 * `formPagePath` vouches for it.
 */
function returnPath(context: RequestContext): string {
  if (context.method === 'GET' || context.method === 'HEAD') {
    return context.url.pathname + context.url.search
  }
  let origin = context.get(SignInOrigin)
  let page = origin === undefined ? null : formPagePath(context.request, origin, PAGES)
  return page ?? routes.home.href()
}

/**
 * The answer to a request that needs a signed-in editor and has none: the sign-in page with the
 * reason when there is one to tell, a lost access or an expiry, which is said rather than renewed;
 * otherwise a silent sign-in through Google, which comes back where it was headed or ends on the
 * sign-in page without a message. `csrf()` gives the same answer to a form whose session expired
 * with its token, so an expiry mid-submit reads as one.
 */
export async function signInRedirect(
  context: RequestContext,
  signedInUntil: SignedInUntilCookie,
  returnTo?: string,
): Promise<Response> {
  let redirectTo = returnTo ?? returnPath(context)
  let params = new URLSearchParams({ redirectTo })
  let headers = new Headers()

  let loss = context.get(AccessLoss)
  let end = await readSignInEnd(signedInUntil, context.request, Temporal.Now.instant())
  if (loss !== null) {
    params.set('error', loss)
    // A refusal is not an expiry: the marker goes, so a later visit is not taken for one.
    if (loss !== 'unavailable' && end !== 'none') {
      headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
    }
  } else if (end === 'expired') {
    params.set('error', 'expired')
    // Said once: the next visit without a session is a plain one.
    headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
  }

  let response = params.has('error')
    ? redirect(`${routes.auth.signIn.href()}?${params}`, 303)
    : redirect(silentStartPath(routes.auth.google.start.href(), redirectTo), 303)
  for (let cookie of headers.getSetCookie()) response.headers.append('Set-Cookie', cookie)
  return response
}

/**
 * Protects the page Korektura: an editor-in-chief or a proofreader may in, and an anonymous
 * request goes to the sign-in page.
 */
export function requireProofreading(signedInUntil: SignedInUntilCookie) {
  return requireAuth<Person>({
    onFailure: (context) => signInRedirect(context, signedInUntil),
  })
}

/** Whether the request is an editor-in-chief's; read under `loadAuth()`. */
export function isEditorInChief(context: Pick<RequestContext, 'get'>): boolean {
  let state = context.get(Auth)
  return state?.ok === true && (state.identity as Person).isEditor
}

/**
 * Protects a screen of the editors-in-chief: an anonymous request goes to the sign-in page, and
 * a proofreader who is not an editor-in-chief is refused in place with 403, at the address they
 * asked for (`10d`). A form they post writes nothing and gets the same page.
 *
 * `returnTo` replaces the address it would come back to, for a route that cannot be visited
 * twice: the return from Google carries a code that is spent once used.
 */
export function requireEditor(signedInUntil: SignedInUntilCookie, returnTo?: string) {
  let signedIn = requireAuth<Person>({
    onFailure: (context) => signInRedirect(context, signedInUntil, returnTo),
  })
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, () => {
      let state = context.get(Auth)
      let person = state?.ok === true ? (state.identity as Person) : null
      return person?.isEditor === true
        ? next()
        : Promise.resolve(renderEditorsOnly(context, person))
    })
  return middleware
}
