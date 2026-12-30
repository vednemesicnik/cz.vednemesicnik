import { ROLE_LOST_MESSAGE } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'

import { routes } from '../routes.ts'
import { requireEditor, signedInEditor } from './auth.server.ts'

/**
 * Protects Settings. To somebody who does not administer they do not exist: a page asked for
 * answers 404, and a form they sent, which they could have opened only while they still
 * administered, goes to the invoices with the error toast.
 *
 * @param options.returnTo Where the sign-in comes back to instead of the request's own path.
 */
export function requireAdministrator(options: { returnTo?: string } = {}) {
  let signedIn = requireEditor(options)
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, () => {
      if (signedInEditor(context).isAdministrator) return next()
      if (context.method === 'GET' || context.method === 'HEAD') {
        return Promise.resolve(new Response('Not Found', { status: 404 }))
      }
      flashToast(context, { message: ROLE_LOST_MESSAGE, tone: 'error' })
      /* Straight to the list and not to `/`, whose own redirect would take the toast. Whoever is
         signed in and does not administer is a member, so the list is theirs. */
      return Promise.resolve(redirect(routes.invoices.index.href(), 303))
    })
  return middleware
}
