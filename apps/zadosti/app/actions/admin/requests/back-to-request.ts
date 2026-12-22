import { redirect } from 'remix/response/redirect'

import { routes } from '../../../routes.ts'

/** What an action leaves its request with: the request's own page, read again. */
export function backToRequest(id: string): Response {
  return redirect(routes.admin.requests.show.href({ id }), 303)
}
