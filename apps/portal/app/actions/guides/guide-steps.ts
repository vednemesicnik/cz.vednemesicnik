import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { routes } from '../../routes.ts'
import { NOT_KEEPER_MESSAGE } from './guide-words.ts'

/* The answers of the guides' actions that do not draw a page. */

/** To the guide's page, with `message` in a toast. */
export function toGuide(context: { get(key: unknown): unknown }, key: string, message: string) {
  flashToast(context, { message, tone: 'neutral' })
  return redirect(routes.guides.show.href({ key }), 303)
}

/**
 * A change refused because the person may no longer write where the guide is or would go: their
 * group changed while the form stood open. The guide's page, with why.
 */
export function notKeeper(context: { get(key: unknown): unknown }, key: string): Response {
  flashToast(context, { message: NOT_KEEPER_MESSAGE, tone: 'error' })
  return redirect(routes.guides.show.href({ key }), 303)
}
