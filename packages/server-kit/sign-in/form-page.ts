/**
 * The page a form refused for lack of a sign-in was sent from, to come back to after signing in:
 * the form's action is dropped, its page is not. Only when the browser said so in `Referer` and
 * the page is the app's own, at `origin` and under `under`; otherwise `null`.
 *
 * @param origin - The configured origin: behind a TLS-terminating proxy the request's own URL
 *   says `http:` while the browser sent `https:`.
 * @param under - The part of the app the sign-in covers, `/admin`; the whole app by default.
 */
export function formPagePath(request: Request, origin: string, under = ''): string | null {
  let referer = request.headers.get('Referer')
  if (referer === null) return null

  try {
    let from = new URL(referer)
    let isUnder = under === '' || from.pathname.startsWith(`${under}/`)
    return from.origin === origin && isUnder ? from.pathname + from.search : null
  } catch {
    return null
  }
}
