import { createCookie } from 'remix/cookie'
import type { Middleware } from 'remix/router'

import type { ThemeChoice } from '../ui/theme.ts'
import { Theme, parseTheme } from '../ui/theme.ts'

/**
 * The editor's theme, in its own cookie.
 *
 * **Its own, and not the session**, for two reasons. It is a preference rather than an
 * identity, and it has to survive signing out: the sign-in page renders the same shell
 * as everything else, so an editor whose system is dark and whose choice is light would
 * otherwise meet a dark sign-in page followed by a light app, every time.
 *
 * **A cookie rather than `localStorage`** because the theme has to be on `<html>` in the
 * first byte the server sends. Storage never reaches the server, so reading it would mean
 * a blocking inline script in `<head>` — in an app where every form works without
 * JavaScript, and one that would become a CSP nonce the day this repository gets one.
 *
 * Unsigned, unlike `sessionCookie`: there is nothing here to protect, it is a colour.
 * That also keeps `SESSION_SECRET`'s boot-time requirement out of a preference. It stays
 * `httpOnly` all the same — nothing on the client has any reason to read it, because the
 * switch is an ordinary POST.
 */
export const themeCookie = createCookie('billing_theme', {
  /*
   * The value lands base64-encoded — `billing_theme=ZGFyaw==` rather than `=dark`. That is
   * the library's doing and not a choice: `@remix-run/cookie` encodes unconditionally, and
   * its `encode`/`decode` options sit on top of that rather than replacing it. Worth
   * knowing before anyone reads the cookie in devtools and concludes it is corrupt.
   */
  httpOnly: true,
  maxAge: 60 * 60 * 24 * 365,
  path: '/',
  sameSite: 'Lax',
  secure: process.env.NODE_ENV === 'production',
})

/** The `Set-Cookie` that stores a choice, or forgets one for "podle systému". */
export async function serializeTheme(choice: ThemeChoice | undefined): Promise<string> {
  /*
   * Forgetting is an expiry, not a third stored value: "podle systému" is the absence of
   * a cookie, so choosing it has to leave the browser carrying nothing.
   */
  return choice === undefined
    ? themeCookie.serialize('', { maxAge: 0 })
    : themeCookie.serialize(choice)
}

/**
 * Puts the theme on the request context, for `Document` to stamp onto `<html>`.
 *
 * Reads per-request state and publishes it under a key a component consumes, the way
 * `takeToasts` does. It needs nothing but the request's own headers, so it runs with the
 * other loaders — below the static-file middleware, so an asset request still exits
 * before it, and after `asyncContext()`, which is what makes `getContext()` legal at all.
 */
export function loadTheme(): Middleware<{
  key: typeof Theme
  property: 'theme'
  value: ThemeChoice | undefined
}> {
  return async (context, next) => {
    let stored = await themeCookie.parse(context.request.headers.get('Cookie'))

    context.set(Theme, parseTheme(typeof stored === 'string' ? stored : undefined))

    return next()
  }
}
