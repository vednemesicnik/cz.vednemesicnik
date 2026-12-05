import { auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'

import {
  ADMINISTRATOR_SESSION_KEY,
  type SignedInUntilCookie,
  type StoredAdministrator,
} from '../auth/session.server.ts'
import type { AdministratorStore } from '../data/administrators.server.ts'
import { now, parseStamp } from '../domain/time.ts'
import { routes } from '../routes.ts'

/** What the refusal of a request without a sign-in reads; `loadAdministrator()` sets it. */
export type SignInSetup = {
  /** Where the app is reached, which a form's page is checked against. */
  origin: string
  signedInUntil: SignedInUntilCookie
}

const SignIn = createContextKey<SignInSetup>()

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

  /* Into the context, because the refusal that reads it is built by every controller's
     `requireAdministrator()` and by `csrf()`, which are never handed the configuration. */
  let withSetup: Middleware<any> = (context, next) => {
    context.set(SignIn, setup)
    return middleware(context, next)
  }
  return withSetup as typeof middleware
}

/**
 * Where a refused request should come back to after signing in, as in Publikace.
 *
 * A page asked for with `GET` is itself. A form sent with `POST` cannot be repeated by a
 * redirect, so it is the page the form was on, when the browser said so and it is one of the
 * administrators' (`20t`: the action is dropped, the dialog opens again); otherwise the requests.
 */
function returnPath(context: RequestContext, origin: string): string {
  if (context.method === 'GET' || context.method === 'HEAD') {
    return context.url.pathname + context.url.search
  }

  let fallback = routes.admin.requests.index.href()
  let referer = context.request.headers.get('Referer')
  if (referer === null) return fallback

  try {
    let from = new URL(referer)
    // Against the configured origin: behind a TLS-terminating proxy the request's own URL says
    // `http:` while the browser sent `https:`.
    let isAdminPage = from.pathname.startsWith(`${routes.admin.index.href()}/`)
    return from.origin === origin && isAdminPage ? from.pathname + from.search : fallback
  } catch {
    return fallback
  }
}

/**
 * The answer to a request that needs a signed-in administrator and has none: the sign-in page,
 * with where it was headed and `expired` when the sign-in ran out (`20t`). `csrf()` gives the
 * same answer to a form whose session expired with its token, so an expiry mid-submit reads as
 * one. A marker still in the future means the session ended early — the administrator replaced
 * in the deployment — and gets no word.
 */
export async function signInRedirect(context: RequestContext): Promise<Response> {
  let setup = context.get(SignIn)
  if (setup === undefined) throw new Error('signInRedirect() runs behind loadAdministrator()')
  let { origin, signedInUntil } = setup
  let params = new URLSearchParams({ redirectTo: returnPath(context, origin) })
  let clear: string | null = null

  let until = parseStamp(await signedInUntil.parse(context.request.headers.get('Cookie')))
  if (until !== null && Temporal.Instant.compare(until, now()) <= 0) {
    params.set('error', 'expired')
    // Said once: the next visit without a session is a plain one.
    clear = await signedInUntil.serialize('', { maxAge: 0 })
  }

  let response = redirect(`${routes.admin.signIn.href()}?${params}`, 303)
  if (clear !== null) response.headers.append('Set-Cookie', clear)
  return response
}

/** Protects a screen of the administrators: anybody else goes to the sign-in page. */
export function requireAdministrator() {
  return requireAuth<SignedInAdministrator>({ onFailure: signInRedirect })
}
