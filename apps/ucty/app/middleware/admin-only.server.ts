import { RoutePattern } from 'remix/route-pattern'
import type { Middleware } from 'remix/router'

import { routes } from '../routes.ts'

/*
 * Only the administrators' pages have a session (`20a`–`20f`). The applicant's pages are public,
 * so the session, the sign-in and CSRF, whose token lives in the session, do not run for them at
 * all: a session middleware that ran would answer with a session cookie. Their own cookie,
 * `ucty_request`, binds the code step to its unverified request, and `cop()` refuses a POST from
 * another site on every path.
 *
 * The administrators' paths are those of the group `routes.admin`, known by their first segment
 * (`/requests`, `/settings`, `/sign-in`, `/sign-out`), so a page added to the group carries its
 * scope with it.
 */

/* A route is `{ method, pattern }`, whose pattern serializes its pathname without the leading `/`
   (`sign-in/google`); anything else in the group is a group of its own. */
export function firstSegments(tree: object): string[] {
  if ('pattern' in tree && tree.pattern instanceof RoutePattern) {
    return [tree.pattern.toJSON().pathname.split('/')[0] ?? '']
  }
  return Object.values(tree).flatMap(firstSegments)
}

/**
 * The first segment of a request's path, decoded, because the router decodes a path before it
 * matches: `/%72equests` reaches the administrators' pages as `/requests` does, and a middleware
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

const ADMIN_SEGMENTS = new Set(firstSegments(routes.admin))

/** Whether the path is one of the administrators'. */
export function isAdminPath(pathname: string): boolean {
  return ADMIN_SEGMENTS.has(firstSegmentOf(pathname))
}

/** Runs `middleware` for the administrators' paths only. */
export function onlyForAdmin<T extends Middleware<any>>(middleware: T): T {
  let scoped: Middleware<any> = (context, next) =>
    isAdminPath(context.url.pathname) ? middleware(context, next) : next()
  return scoped as T
}
