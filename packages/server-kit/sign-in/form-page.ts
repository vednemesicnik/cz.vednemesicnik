import { createMultiMatcher } from 'remix/route-pattern/match'
import { Route } from 'remix/routes'

/** Whether a path is one of the app's pages: an address a `GET` reaches. */
export type IsPage = (path: string) => boolean

/** A route map as `route()` from `remix/routes` builds it, nested to any depth. */
type RouteMap = { readonly [name: string]: Route | RouteMap }

/* Only the path is matched; the host is a placeholder the patterns never name. */
const BASE = 'http://app.invalid'

/**
 * The app's pages, from its route map: every route a `GET` reaches (`get()`, or one that takes
 * any method). A form's action answers `POST` alone, so it is not one, even where a refused form
 * is drawn at it.
 *
 * @param routes - The app's `routes`.
 * @returns Whether a path is one of them.
 */
export function appPages(routes: RouteMap): IsPage {
  let matcher = createMultiMatcher<true>()
  let add = (map: RouteMap) => {
    for (let entry of Object.values(map)) {
      if (entry instanceof Route) {
        if (entry.method === 'GET' || entry.method === 'ANY') matcher.add(entry.pattern, true)
      } else {
        add(entry)
      }
    }
  }
  add(routes)
  return (path) => matcher.match(new URL(path, BASE)) !== null
}

/**
 * The page a form refused for lack of a sign-in was sent from, to come back to after signing in:
 * the form's action is dropped, its page is not. Only when the browser said so in `Referer` and
 * the page is the app's own, at `origin` and under `under`; otherwise `null`.
 *
 * A form refused for its content is drawn at its action, so `Referer` can name an address that
 * answers no `GET`. Then it is the nearest page above it, `/settings` for `/settings/access`,
 * without the query, which belonged to the action.
 *
 * @param origin - The configured origin: behind a TLS-terminating proxy the request's own URL
 *   says `http:` while the browser sent `https:`.
 * @param isPage - The app's pages, from `appPages()`.
 * @param under - The part of the app the sign-in covers, `/admin`; the whole app by default.
 */
export function formPagePath(
  request: Request,
  origin: string,
  isPage: IsPage,
  under = '',
): string | null {
  let referer = request.headers.get('Referer')
  if (referer === null) return null

  let from: URL
  try {
    from = new URL(referer)
  } catch {
    return null
  }
  let isUnder = (path: string) => under === '' || path.startsWith(`${under}/`)
  /* A path that opens with `//` reads as another host wherever it is resolved. */
  if (from.origin !== origin || from.pathname.startsWith('//') || !isUnder(from.pathname)) {
    return null
  }
  if (isPage(from.pathname)) return from.pathname + from.search

  let path = from.pathname
  while (path.length > 1) {
    path = path.slice(0, path.lastIndexOf('/')) || '/'
    if (!isUnder(path)) return null
    if (isPage(path)) return path
  }
  return null
}
