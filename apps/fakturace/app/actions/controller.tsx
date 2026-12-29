import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import { routes } from '../routes.ts'

export default createController(routes, {
  actions: {
    /*
     * `/assets/*` is answered by `serveAssets()` in the middleware chain, above
     * everything that reads a session, so only a file it does not serve comes here.
     */
    assets() {
      return new Response('Not Found', { status: 404 })
    },

    /*
     * There is no landing page: this is an internal tool, and a member comes here for the list of
     * invoices. An administrator who is no member goes to Settings, the one place that is theirs
     * (`2b`); the list would refuse them at once. Somebody not signed in goes to the list too,
     * which sends them to sign in and brings them back.
     */
    home(context) {
      let { auth } = context
      let isMember = !auth.ok || auth.identity.standing === 'member'
      return redirect(isMember ? routes.invoices.index.href() : routes.settings.index.href())
    },
  },
})
