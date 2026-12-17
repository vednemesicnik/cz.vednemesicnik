import { redirect } from 'remix/response/redirect'

import { ROLE_LOST_MESSAGE } from '../../middleware/auth.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

/* What every change in Settings reads of its request, and its answers that do not draw the page. */

/**
 * What the page's helpers read of an action's context. Loose on purpose: the actions' contexts
 * differ in their params, and the session and the form are read back by their keys.
 */
export type PageContext = {
  get(key: unknown): unknown
  render: AppContext['render']
  set: AppContext['set']
}

export function formText(context: PageContext, name: string): string {
  let value = (context.get(FormData) as FormData).get(name)
  return typeof value === 'string' ? value : ''
}

/** A row's id from the address, or `null` for anything that cannot be one. */
export function idParam(value: string | undefined): number | null {
  return value !== undefined && /^[1-9][0-9]{0,15}$/.test(value) ? Number(value) : null
}

export function backToSettings(): Response {
  return redirect(routes.settings.index.href(), 303)
}

/**
 * A change refused because its sender is no longer an administrator: Settings is not theirs to
 * see, so they go to `/` with the error toast (`20a`).
 */
export function roleLost(context: PageContext): Response {
  flashToast(context, { message: ROLE_LOST_MESSAGE, tone: 'error' })
  return redirect(routes.home.href(), 303)
}
