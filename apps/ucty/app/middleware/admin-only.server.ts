import { redirect } from 'remix/response/redirect'
import { RoutePattern } from 'remix/route-pattern'
import type { Middleware } from 'remix/router'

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

/* A route is `{ method, pattern }`, whose pattern serializes its pathname without the leading `/`
   (`admin/sign-in/google`); anything else in the group is a group of its own. */
export function firstSegments(tree: object): string[] {
  if ('pattern' in tree && tree.pattern instanceof RoutePattern) {
    return [tree.pattern.toJSON().pathname.split('/')[0] ?? '']
  }
  return Object.values(tree).flatMap(firstSegments)
}

/**
 * The first segment of a request's path, decoded, because the router decodes a path before it
 * matches: `/%61dmin` reaches the administrators' pages as `/admin` does, and a middleware
 * scoped by this segment has to agree with it.
 */
export function firstSegmentOf(pathname: string): string {
  let segment = pathname.split('/')[1] ?? ''
  try {
    return decodeURIComponent(segment)
  } catch {
    /* A malformed escape matches no route, so the raw text is as good as any. */
    return segment
  }
}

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
