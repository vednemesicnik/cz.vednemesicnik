import { redirect } from 'remix/response/redirect'
import { firstSegmentOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { Middleware } from 'remix/router'

export { firstSegmentOf, firstSegments } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

/*
 * Only the administrators' pages have a session (`20a`–`20f`). The applicant's pages are public,
 * so the session, the sign-in and CSRF, whose token lives in the session, do not run for them at
 * all: a session middleware that ran would answer with a session cookie. Their own cookie,
 * `ucty_request`, binds the code step to its unverified request, and `cop()` refuses a POST from
 * another site on every path.
 *
 * The administrators' pages are those under `/admin` (`routes.admin`), and the session cookie is
 * sent there only (`Path=/admin`).
 */

const ADMIN_SEGMENT = 'admin'

/** Whether the path is one of the administrators'. */
export function isAdminPath(pathname: string): boolean {
  return firstSegmentOf(pathname) === ADMIN_SEGMENT
}

/**
 * Sends an administrators' path whose first segment is percent-encoded (`/%61dmin/requests`) to
 * the one written plainly. The router would serve it, but a browser matches a cookie's `Path`
 * against the path as written, so the session would not come with it, and a signed-in
 * administrator would be sent to the sign-in and back there without end.
 */
export function plainAdminPath(): Middleware {
  return (context, next) => {
    let { pathname, search } = context.url
    let segments = pathname.split('/')
    if (segments[1] === ADMIN_SEGMENT || !isAdminPath(pathname)) return next()
    segments[1] = ADMIN_SEGMENT
    return redirect(segments.join('/') + search, 308)
  }
}

/** Runs `middleware` for the administrators' paths only. */
export function onlyForAdmin<T extends Middleware<any>>(middleware: T): T {
  let scoped: Middleware<any> = (context, next) =>
    isAdminPath(context.url.pathname) ? middleware(context, next) : next()
  return scoped as T
}
