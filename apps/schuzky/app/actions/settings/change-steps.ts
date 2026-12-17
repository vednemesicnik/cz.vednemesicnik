import {
  formText,
  roleLost as kitRoleLost,
  rowIdParam,
} from '@vednemesicnik/server-kit/settings-change.server.ts'

import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'

/* What every change in Settings reads of its request, and its answer to a role lost meanwhile. */

/**
 * What the page's helpers read of an action's context. Loose on purpose: the actions' contexts
 * differ in their params, and the session and the form are read back by their keys.
 */
export type PageContext = {
  get(key: unknown): unknown
  render: AppContext['render']
  set: AppContext['set']
}

export { formText, rowIdParam }

/**
 * A change refused because its sender is no longer an administrator: Settings is not theirs to
 * see, so they go to `/` with the error toast (`16a`).
 */
export function roleLost(context: PageContext): Response {
  return kitRoleLost(context, routes.home.href())
}
