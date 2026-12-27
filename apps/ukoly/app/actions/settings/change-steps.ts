import { redirect } from 'remix/response/redirect'
import { roleLost as kitRoleLost } from '@vednemesicnik/server-kit/settings-change.server.ts'

import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'

/* The answers of a change in Settings that do not draw the page. */

/**
 * What the page's helpers read of an action's context. Loose on purpose: the actions' contexts
 * differ in their params, and the session and the form are read back by their keys.
 */
export type PageContext = {
  get(key: unknown): unknown
  render: AppContext['render']
  set: AppContext['set']
  url: URL
}

export function backToSettings(): Response {
  return redirect(routes.settings.index.href(), 303)
}

/**
 * A change refused because its sender is no longer an administrator: Settings is not theirs to
 * see, so they go to `/` with the error toast.
 */
export function roleLost(context: PageContext): Response {
  return kitRoleLost(context, routes.home.href())
}
