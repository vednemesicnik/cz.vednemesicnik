import type { Middleware } from 'remix/router'

/*
 * Only the administrators' pages under `/admin` have a session (`20a`–`20f`). The applicant's
 * pages are public, so the session, the sign-in and CSRF, whose token lives in the session, do
 * not run for them at all: a session middleware that ran would answer with a session cookie. Their
 * own cookie, `ucty_request`, binds the code step to its unverified request, and `cop()` refuses
 * a POST from another site on every path.
 */

const ADMIN_PREFIX = '/admin'

/** Whether the path is one of the administrators', `/admin` itself included. */
export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`)
}

/** Runs `middleware` for the administrators' paths only. */
export function onlyForAdmin<T extends Middleware<any>>(middleware: T): T {
  let scoped: Middleware<any> = (context, next) =>
    isAdminPath(context.url.pathname) ? middleware(context, next) : next()
  return scoped as T
}
