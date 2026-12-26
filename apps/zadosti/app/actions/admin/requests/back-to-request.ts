import { redirect } from 'remix/response/redirect'

import type { PageContext } from './request-access.tsx'
import { queueViewOf, requestHref } from './queue-view.ts'

/** What an action leaves its request with: the request's own page, read again. */
export function backToRequest(context: Pick<PageContext, 'url'>, id: string): Response {
  return redirect(requestHref({ id, view: queueViewOf(context) }), 303)
}
