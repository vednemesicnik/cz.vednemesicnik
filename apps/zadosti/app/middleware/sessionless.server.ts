import {
  firstSegmentOf,
  firstSegments,
  outsideSegments,
} from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { Middleware } from 'remix/router'

import { routes } from '../routes.ts'

/*
 * The app is signed in from its root: the session, the sign-in and CSRF, whose token lives in the
 * session, run for every path but two named prefixes. The public forms (`/form/<kind>/…`, the
 * group `routes.form`) are filled in by people who never sign in, and a session middleware that
 * ran would answer them with a session cookie; each form's own cookie (`zadosti_request`,
 * `zadosti_donation`) binds the code step to its unverified request, and `cop()` refuses a POST
 * from another site on every path. The API (`/api/…`, the group `routes.api`) is called by other apps' servers, which carry no cookie
 * and prove themselves by a signed envelope.
 *
 * Both are known by their first segment decoded, as the router decodes it before it matches, so
 * `/%66orm/…` is a public form too and gets no session; a raw prefix would let it through
 * (Publikace's #1551).
 */

const SESSIONLESS_SEGMENTS = new Set([...firstSegments(routes.form), ...firstSegments(routes.api)])

/** Whether the path is a public form's or the API's, `/%66orm/…` as `/form/…`. */
export function isSessionlessPath(pathname: string): boolean {
  return SESSIONLESS_SEGMENTS.has(firstSegmentOf(pathname))
}

/** Runs `middleware` everywhere but the public forms and the API. */
export function withSession<T extends Middleware<any>>(middleware: T): T {
  return outsideSegments(SESSIONLESS_SEGMENTS, middleware)
}
