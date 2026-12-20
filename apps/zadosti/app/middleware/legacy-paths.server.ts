import { redirect } from 'remix/response/redirect'
import { firstSegmentOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { Middleware } from 'remix/router'

import { routes } from '../routes.ts'

/*
 * Until #1586 the applicant's form stood at the root (`/`, `/code`, `/sent`) and the
 * administration under `/admin`. Links to those paths outlive the move: Schůzky's link and the
 * e-mails it sent carry `/?from=schuzky`, and a notice e-mail links `/admin/requests/<id>` for the
 * six months its request is kept. So each is sent for good (`308`, which keeps a POST a POST) to
 * the path that now holds it, with its query.
 */

const LEGACY_ADMIN_SEGMENT = 'admin'
const LEGACY_FORM_PATHS = new Set(['/code', '/code/resend', '/sent'])

/** Where a path from before the move now stands, or `null` for a path that did not move. */
export function movedPath(method: string, url: URL): string | null {
  let { pathname, search } = url
  if (firstSegmentOf(pathname) === LEGACY_ADMIN_SEGMENT) {
    return `/${pathname.split('/').slice(2).join('/')}${search}`
  }
  let form = routes.form.account.index.href()
  if (LEGACY_FORM_PATHS.has(pathname)) return `${form}${pathname}${search}`
  /* The root is the administration's now; only the form's own visits are sent on: one that came
     from another app (`?from=`) and a form sent from a page drawn before the move. */
  if (pathname === '/' && (method === 'POST' || url.searchParams.has('from'))) {
    return `${form}${search}`
  }
  return null
}

/** Sends a path from before the move to where it stands now. */
export function legacyPaths(): Middleware {
  return (context, next) => {
    let moved = movedPath(context.method, context.url)
    return moved === null ? next() : redirect(moved, 308)
  }
}
