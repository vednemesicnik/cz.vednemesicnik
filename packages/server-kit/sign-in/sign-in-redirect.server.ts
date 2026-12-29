import { redirect } from 'remix/response/redirect'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'

import { forgetSignInEnd, readSignInEnd, type SignedInUntilCookie } from './cookies.ts'
import { formPagePath, type IsPage } from './form-page.ts'
import { silentStartPath } from './silent-sign-in.ts'

/** What the refusal of a request without a sign-in reads, set by the app's identity middleware. */
export type SignInSetup = {
  /** Where the app is reached, which a form's page is checked against. */
  origin: string
  signedInUntil: SignedInUntilCookie
}

/** What the refusal reads of a request's context, whatever its params and entries. */
export type SignInContext = Pick<RequestContext, 'get' | 'method' | 'request' | 'url'>

/** Where an app's refusals lead: its policy. */
export type SignInRedirectOptions = {
  /** Where a refused form comes back to when no page of the app vouches for it. */
  fallbackPath: string
  /** The way to Google, which a request without a sign-in takes silently. */
  googleStartPath: string
  now?: () => Temporal.Instant
  /** The app's pages, from `appPages(routes)`. */
  pages: IsPage
  signInPath: string
}

/**
 * The answer to a request that needs a sign-in and has none: a silent sign-in through Google,
 * which comes back to where it was headed or ends on the app's sign-in page without a message;
 * or, when the sign-in ran out, the sign-in page with `expired`, since an expiry is said rather
 * than renewed. `csrf()` gives the same answer to a form whose session expired with its token, so
 * an expiry mid-submit reads as one.
 *
 * Where it was headed: a page asked for with `GET` is itself; a form sent with `POST` cannot be
 * repeated by a redirect, so it is the page the form was on, or the page above an action a
 * refused form was drawn at, when `formPagePath` vouches for it; otherwise `fallbackPath`.
 *
 * A marker still ahead means the session ended early: nothing is said, and the marker goes too,
 * so its time passing later is not taken for an expiry. Either way it is said or kept quiet once.
 */
export function createSignInRedirect({
  fallbackPath,
  googleStartPath,
  now = () => Temporal.Now.instant(),
  pages,
  signInPath,
}: SignInRedirectOptions) {
  let SignIn = createContextKey<SignInSetup>()

  function returnPath(context: SignInContext, origin: string): string {
    if (context.method === 'GET' || context.method === 'HEAD') {
      return context.url.pathname + context.url.search
    }
    return formPagePath(context.request, origin, pages) ?? fallbackPath
  }

  function setupOf(context: SignInContext): SignInSetup {
    let setup = context.get(SignIn)
    if (setup === undefined) throw new Error('signInRedirect() runs behind withSignInSetup()')
    return setup
  }

  return {
    /** Whether this browser's sign-in ran out on its own, which `signInRedirect` then says once. */
    async hasSignInExpired(context: SignInContext): Promise<boolean> {
      let setup = context.get(SignIn)
      if (setup === undefined) return false
      return (await readSignInEnd(setup.signedInUntil, context.request, now())) === 'expired'
    },

    /**
     * @param returnTo Where to come back to instead of the request's own path: a path that carries
     *   a token must not reach the sign-in's query.
     */
    async signInRedirect(context: SignInContext, returnTo?: string): Promise<Response> {
      let { origin, signedInUntil } = setupOf(context)
      let redirectTo = returnTo ?? returnPath(context, origin)

      let end = await readSignInEnd(signedInUntil, context.request, now())
      let response =
        end === 'expired'
          ? redirect(`${signInPath}?${new URLSearchParams({ redirectTo, error: 'expired' })}`, 303)
          : redirect(silentStartPath(googleStartPath, redirectTo), 303)
      if (end !== 'none')
        response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
      return response
    },

    /**
     * The sign-in page with the app's reason, for somebody who is signed in and whom the app does
     * not let on: a silent sign-in would end on that page without a word.
     *
     * @param options.isSignInKept Whether the session still holds, so that a later request may be
     *   let on. Otherwise the marker goes, and its time passing is not taken for an expiry.
     */
    async refusedRedirect(
      context: SignInContext,
      error: string,
      { isSignInKept }: { isSignInKept: boolean },
    ): Promise<Response> {
      let { origin, signedInUntil } = setupOf(context)
      let params = new URLSearchParams({ redirectTo: returnPath(context, origin), error })
      let response = redirect(`${signInPath}?${params}`, 303)
      if (!isSignInKept) {
        response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
      }
      return response
    },

    /**
     * The app's identity middleware with the setup in the context, because the refusal that reads
     * it is built by every `requireX()` and by `csrf()`, which are never handed the configuration.
     */
    withSignInSetup<Wrapped extends Middleware<any>>(
      setup: SignInSetup,
      middleware: Wrapped,
    ): Wrapped {
      let withSetup: Middleware<any> = (context, next) => {
        context.set(SignIn, setup)
        return middleware(context, next)
      }
      return withSetup as Wrapped
    },
  }
}
