import { fileURLToPath } from 'node:url'
import { constants } from 'node:zlib'
import type { Database } from 'remix/data-table'
import { asyncContext } from 'remix/middleware/async-context'
import { Auth } from 'remix/middleware/auth'
import { compression } from 'remix/middleware/compression'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import type { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { staticFiles } from 'remix/middleware/static'
import { createRouter, type MiddlewareContext, type RequestContext } from 'remix/router'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'

import createHomeController from './actions/controller.tsx'
import createAdminController from './actions/admin/controller.tsx'
import createGoogleController from './actions/admin/google/controller.tsx'
import type { Assets } from './assets.ts'
import type { FakeGoogle } from './auth/fake-google.server.ts'
import { createSessionCookie, createSessionStorage } from './auth/session.server.ts'
import { createAdministratorStore } from './data/administrators.server.ts'
import { readSettings } from './data/settings.server.ts'
import {
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
} from './environment.server.ts'
import { onlyForAdmin } from './middleware/admin-only.server.ts'
import { loadAdministrator, signInRedirect } from './middleware/auth.server.ts'
import { releaseGate } from './middleware/release-gate.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { routes } from './routes.ts'

/* `favicon.svg` and the like, from the app's folder whichever directory the process started in. */
const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url))

/**
 * The context every controller sees. Outside `/admin` the session, the sign-in and CSRF are not
 * there, though the type says they are: `onlyForAdmin()` takes their middlewares out at runtime,
 * and the applicant's pages read nothing of them.
 */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof formData>,
    ReturnType<typeof session>,
    ReturnType<typeof loadAdministrator>,
  ]
>

declare module 'remix' {
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  assets: Assets
  database: Database
  environment: Environment
  /** The suite's and the fake app's Google, in place of Google itself. */
  fakeGoogle?: FakeGoogle
}

/** The app's router, on the assets, the database and the configuration `createUcty` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let { database, environment } = dependencies
  let origin = appOrigin(environment)
  let domain = authorizedDomain(environment)
  let administrators = createAdministratorStore(database)

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a refusal and a static file included; Google's callback loses its query there,
     *   - `releaseGate()` next, so that in production nothing below it answers, not even a file,
     *   - `compression()` above the static files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `staticFiles()` and `serveAssets()` — so a file request reaches
     *     no session; `serveAssets()` also leaves the assets in the context,
     *   - `asyncContext()` above `render()`, so every page drawn reaches its stylesheet and
     *     script entry, and before `csrf()`, so `<CsrfField />` reaches the token while the page
     *     is drawn,
     *   - `formData()` before `csrf()`, which reads the token from the submitted body,
     *   - `session()` before `loadAdministrator()`, which reads who signed in out of it, and
     *     before `csrf()`, whose token lives in it,
     *   - `loadAdministrator()` before `csrf()`, so a refused form can tell a lost sign-in apart.
     *
     * The session, the sign-in and CSRF run for `/admin` only (`admin-only.server.ts`).
     */
    middleware: [
      logRequests(),
      releaseGate(environment),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      staticFiles(PUBLIC_DIR, { index: false }),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
      formData(),
      onlyForAdmin(session(createSessionCookie(environment), createSessionStorage(database))),
      onlyForAdmin(loadAdministrator(administrators)),
      onlyForAdmin(
        csrf({
          // Behind a TLS-terminating proxy the request's own URL says `http:`.
          origin,
          /* A form sent after the sign-in ended has lost its token with it: somebody no longer
             signed in is sent to sign in again rather than shown a bare 403. */
          onError: (_reason, context) =>
            context.get(Auth)?.ok === true
              ? new Response('Forbidden', { status: 403 })
              : signInRedirect(context as RequestContext),
        }),
      ),
    ],
  })

  router.map(routes, createHomeController())
  router.map(
    routes.admin,
    createAdminController({
      administrators,
      domain,
      settings: () => readSettings(database, domain),
    }),
  )
  router.map(
    routes.admin.google,
    createGoogleController({
      administrators,
      credentials: googleCredentials(environment),
      domain,
      fake: dependencies.fakeGoogle,
      origin,
    }),
  )

  return router
}
