import { type Action, createAction, type MiddlewareContext } from 'remix/router'
import type { Route } from 'remix/routes'

import type { requireEditor } from '../../middleware/auth.server.ts'
import type { AppContext } from '../../router.ts'

/** What an action here reads once the controller's `requireEditor()` let the request in. */
type EditorContext = MiddlewareContext<[ReturnType<typeof requireEditor>], AppContext>

/**
 * `createAction` for an action of the issues controller, typed with the signed-in editor. The
 * check itself stays on the controller, in front of every action, so that none can be registered
 * without it.
 */
export function editorAction<route extends Route<any, any>>(
  route: route,
  action: Action<route, EditorContext>,
): Action<route, EditorContext> {
  return createAction<route, EditorContext>(route, action)
}
