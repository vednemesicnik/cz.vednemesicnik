import { fileURLToPath } from 'node:url'
import { constants } from 'node:zlib'
import type { Database } from 'remix/data-table'
import { asyncContext } from 'remix/middleware/async-context'
import { Auth } from 'remix/middleware/auth'
import { compression } from 'remix/middleware/compression'
import { cop } from 'remix/middleware/cop'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import type { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { staticFiles } from 'remix/middleware/static'
import { createRouter, type MiddlewareContext, type RequestContext } from 'remix/router'
import {
  createMailer,
  type Mailer,
  mailerUnavailable,
} from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'

import createHomeController from './actions/controller.tsx'
import createAdminController from './actions/admin/controller.tsx'
import createGoogleController from './actions/admin/google/controller.tsx'
import createRequestsController from './actions/admin/requests/controller.tsx'
import createStatusController from './actions/api/controller.ts'
import type { Assets } from './assets.ts'
import { createApplicant } from './actions/request/applicant.server.tsx'
import createRequestController from './actions/request/controller.tsx'
import type { FakeGoogle } from './auth/fake-google.server.ts'
import { createRequestCookie } from './auth/request-cookie.server.ts'
import { createSessionCookie, createSessionStorage } from './auth/session.server.ts'
import { createAdministratorStore } from './data/administrators.server.ts'
import { createLimitStore } from './data/limits.server.ts'
import { createRequestStore } from './data/requests.server.ts'
import {
  adminEmail,
  appOrigin,
  authorizedDomain,
  entrySources,
  type Environment,
  googleCredentials,
  mailSendEndpoint,
  publicMailPerDay,
  statusCallers,
} from './environment.server.ts'
import { onlyForAdmin, plainAdminPath } from './middleware/admin-only.server.ts'
import { outsideApi } from './middleware/outside-api.server.ts'
import { loadAdministrator, signInRedirect } from './middleware/auth.server.ts'
import { releaseGate } from './middleware/release-gate.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { routes } from './routes.ts'

/* `favicon.svg` and the like, from the app's folder whichever directory the process started in. */
const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url))

/**
 * The context every controller sees. Outside the administrators' pages the session, the sign-in
 * and CSRF are not
 * there, though the type says they are: `onlyForAdmin()` takes their middlewares out at runtime,
 * and the applicant's pages read nothing of them. On the status API's paths the parsed form is
 * not there either (`outsideApi()`): the API reads its own body.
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
  // Only an interface merges with Remix's own `RouterTypes`; a type alias would clash with it.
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
  /** The suite's and the fake app's mail service, in place of `oznameni@`'s. */
  mailer?: Mailer
}

/** The app's router, on the assets, the database and the configuration `createUcty` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let { database, environment } = dependencies
  let origin = appOrigin(environment)
  let domain = authorizedDomain(environment)
  let administrators = createAdministratorStore(database)
  let endpoint = mailSendEndpoint(environment)
  let mailer =
    dependencies.mailer ?? (endpoint === null ? mailerUnavailable : createMailer(endpoint))

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a refusal and a static file included; Google's callback loses its query there,
     *   - `releaseGate()` next, so that in production nothing below it answers, not even a file,
     *   - `cop()` before anything that acts on a POST: a form sent from another site is refused
     *     by its `Sec-Fetch-Site`, else its `Origin`; the applicant's pages have no session to
     *     hold a CSRF token, and the administrators' pages check theirs below as well,
     *   - `compression()` above the static files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `staticFiles()` and `serveAssets()` — so a file request reaches
     *     no session; `serveAssets()` also leaves the assets in the context,
     *   - `plainAdminPath()` before the session, so `/%61dmin/…` is sent to `/admin/…`, where the
     *     browser sends the session cookie,
     *   - `asyncContext()` above `render()`, so every page drawn reaches its stylesheet and
     *     script entry, and before `csrf()`, so `<CsrfField />` reaches the token while the page
     *     is drawn,
     *   - `provideRunningVersion()` beside `render()`, for the version line in the panel's foot,
     *   - `formData()` before `csrf()`, which reads the token from the submitted body, and never
     *     on the status API, which reads its own body under a smaller cap
     *     (`outside-api.server.ts`),
     *   - `session()` before `loadAdministrator()`, which reads who signed in out of it, and
     *     before `csrf()`, whose token lives in it,
     *   - `loadAdministrator()` before `csrf()`, so a refused form can tell a lost sign-in apart.
     *
     * The session, the sign-in and CSRF run for the administrators' pages under `/admin` only
     * (`admin-only.server.ts`).
     */
    middleware: [
      logRequests(),
      releaseGate(environment),
      cop(),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      staticFiles(PUBLIC_DIR, { index: false }),
      serveAssets(dependencies.assets),
      plainAdminPath(),
      asyncContext(),
      render(dependencies.assets),
      provideRunningVersion(runningVersion(environment, 'ucty')),
      outsideApi(formData()),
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

  let requests = createRequestStore(database)
  let applicant = createApplicant({
    adminEmail: adminEmail(environment),
    cookie: createRequestCookie(environment),
    domain,
    environment,
    limits: createLimitStore(database),
    mailer,
    mailPerDay: publicMailPerDay(environment),
    origin,
    requests,
    sources: entrySources(environment),
  })
  router.map(routes, createHomeController(applicant))
  router.map(routes.request, createRequestController(applicant))
  router.map(routes.api, createStatusController({ callers: statusCallers(environment), requests }))
  router.map(
    routes.admin,
    createAdminController({ adminEmail: adminEmail(environment), domain, requests }),
  )
  router.map(
    routes.admin.requests,
    createRequestsController({ adminEmail: adminEmail(environment), domain, mailer, requests }),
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
