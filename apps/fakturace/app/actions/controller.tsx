import { redirect } from 'remix/response/redirect'
import { createAction, createController } from 'remix/router'

import { requireEditor } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'

/**
 * `/` leads on: there is no landing page, since this is an internal tool and a member comes for the
 * list of invoices. An administrator who is no member goes to Settings, the one place that is theirs
 * (`2b`); the list would refuse them at once. Its own guard and not the list's, so that a sign-in
 * started here comes back here and is led by who signed in.
 */
const home = createAction(routes.home, {
  middleware: [requireEditor()],
  handler({ auth }) {
    let isMember = auth.identity.standing === 'member'
    return redirect(isMember ? routes.invoices.index.href() : routes.settings.index.href())
  },
})

export default createController(routes, {
  actions: {
    /*
     * `/assets/*` is answered by `serveAssets()` in the middleware chain, above
     * everything that reads a session, so only a file it does not serve comes here.
     */
    assets() {
      return new Response('Not Found', { status: 404 })
    },

    home,
  },
})
