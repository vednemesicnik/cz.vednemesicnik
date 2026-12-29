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
     * There is no landing page: this is an internal tool and the invoice list is
     * what everyone comes here for.
     */
    home() {
      return redirect(routes.invoices.index.href())
    },
  },
})
