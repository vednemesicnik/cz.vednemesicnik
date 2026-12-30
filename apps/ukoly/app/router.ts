import { fileURLToPath } from 'node:url'
import { constants } from 'node:zlib'
import type { Database } from 'remix/data-table'
import { asyncContext } from 'remix/middleware/async-context'
import { Auth } from 'remix/middleware/auth'
import { compression } from 'remix/middleware/compression'
import { cop } from 'remix/middleware/cop'
import { csrf } from 'remix/middleware/csrf'
import type { formData } from 'remix/middleware/form-data'
import type { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import {
  createRouter,
  type Middleware,
  type MiddlewareContext,
  type RequestContext,
} from 'remix/router'
import { firstSegments, outsideSegments } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import { readForm } from '@vednemesicnik/server-kit/middleware/read-form.server.ts'
import { referrerPolicy } from '@vednemesicnik/server-kit/middleware/referrer-policy.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'
import { serveManual } from '@vednemesicnik/server-kit/middleware/serve-manual.server.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import createPortalWaitingController from './actions/api/portal/controller.ts'
import createHomeController from './actions/controller.tsx'
import createGoogleController from './actions/google/controller.tsx'
import createAdministratorsController from './actions/settings/admins/controller.ts'
import createBoardsController from './actions/settings/boards/controller.ts'
import createSettingsController from './actions/settings/controller.tsx'
import { createRenderSettings } from './actions/settings/render-settings.tsx'
import createTasksController from './actions/tasks/controller.ts'
import type { Assets } from './assets.ts'
import { provideGroups } from './auth/membership.server.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
} from './auth/session.server.ts'
import { createBoardStore } from './data/boards.server.ts'
import { createPeopleStore } from './data/people.server.ts'
import { createTaskStore } from './data/tasks.server.ts'
import { ADMINISTRATOR_FIELD } from './domain/settings-fields.ts'
import { now } from './domain/time.ts'
import {
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
  portalCallers,
} from './environment.server.ts'
import { loadPerson, signInRedirect } from './middleware/auth.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { routes } from './routes.ts'

/* The app's `static/` folder, whichever directory the process was started in: the manual's. */
const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

/* The largest form Úkoly reads: a task, whose description of 4 000 characters and five links take
   at most about 170 KiB, at 12 bytes for a character once URL-encoded. */
const FORM_MAX_SIZE = 256 * 1024

/**
 * The answer to a form whose CSRF token did not hold: a bare 403 for somebody signed in, and the
 * sign-in page for anybody else, whose token went with the session.
 */
function refusedForm(context: RequestContext): Response | Promise<Response> {
  if (context.get(Auth)?.ok === true) return new Response('Forbidden', { status: 403 })
  return signInRedirect(context)
}

const API_SEGMENTS = firstSegments(routes.api)

/** Runs `middleware` everywhere but the API's paths. */
function outsideApi<T extends Middleware<any>>(middleware: T): T {
  return outsideSegments(API_SEGMENTS, middleware)
}

/**
 * The context every controller sees. On the API's paths the form, the session and the person are
 * not there, though the type says they are (`outsideApi()`), and the API reads none of them.
 */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof formData>,
    ReturnType<typeof session>,
    ReturnType<typeof loadPerson>,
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
  /** The membership service (`SCRIPT__Auth__Group_Membership`), or its fake. */
  checkMembership: MembershipCheck
  database: Database
  environment: Environment
  /** The suite's and the fake app's Google, in place of Google itself. */
  fakeGoogle?: FakeGoogle
}

/** The app's router, on what `createUkoly` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let { checkMembership, database, environment } = dependencies
  let origin = appOrigin(environment)
  let domain = authorizedDomain(environment)
  let signedInUntil = createSignedInUntilCookie(environment)
  let chooseAccount = createChooseAccountCookie(environment)
  let administrators = createAdministratorStore(database, { changeField: ADMINISTRATOR_FIELD })
  let settingsChanges = createSettingsChangeStore(database)
  let people = createPeopleStore(database)
  let boards = createBoardStore(database)
  let tasks = createTaskStore(database)
  let answers = createGroupAnswers(checkMembership, now)
  let groups = { answers, boards }

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a refusal and a static file included; Google's callback, the sign-in and the search
     *     of an archive lose their query there,
     *   - `referrerPolicy()` right under it, so every answer carries the header, a refusal too,
     *   - `cop()` before anything that acts on a POST: a form sent from another site is refused
     *     by its `Sec-Fetch-Site`, else its `Origin`,
     *   - `compression()` above the files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `serveFavicons()`, `serveManual()` and `serveAssets()` — so a
     *     file request reaches no session and the manual sets no cookie; `serveAssets()` also
     *     leaves the assets in the context,
     *   - `asyncContext()` above `render()`, so every page drawn reaches its stylesheet and
     *     script entry, and before `csrf()`, so `<CsrfField />` reaches the token while the page
     *     is drawn,
     *   - `provideRunningVersion()` beside `render()`, for the version line in the panel's foot,
     *   - `readForm()` before `csrf()`, which reads the token from the submitted body; a body
     *     that will not parse reads as an empty form, which `csrf()` then refuses, and one over
     *     its limit is answered 413,
     *   - `session()` before `loadPerson()`, which reads who signed in out of it, and before
     *     `csrf()`, whose token lives in it,
     *   - `loadPerson()` before `csrf()`, so a refused form can tell a lost sign-in apart,
     *   - `provideGroups()` beside it, for the panel's boards and tasks and those of every page.
     *
     * The API (`/api/…`) runs without the last five (`outsideApi()`): it sets no cookie, reads its
     * own body under a smaller limit and is proved by its signature, not by a token.
     */
    middleware: [
      logRequests(),
      referrerPolicy(),
      cop(),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      serveFavicons(),
      serveManual(STATIC_DIR),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
      provideRunningVersion(runningVersion(environment, 'ukoly')),
      outsideApi(readForm({ maxTotalSize: FORM_MAX_SIZE })),
      outsideApi(session(createSessionCookie(environment), createSessionStorage(database))),
      outsideApi(loadPerson({ administrators, people }, { origin, signedInUntil })),
      outsideApi(provideGroups({ ...groups, tasks })),
      outsideApi(
        csrf({
          // Behind a TLS-terminating proxy the request's own URL says `http:`.
          origin,
          /* A form sent after the session ended has lost its token with it: somebody not signed
             in is sent back where they can start again rather than shown a bare 403. */
          onError: (_reason, context) => refusedForm(context as RequestContext),
        }),
      ),
    ],
  })

  router.map(routes, createHomeController({ boards, chooseAccount, domain, signedInUntil, tasks }))
  router.map(
    routes.api.portal,
    createPortalWaitingController({
      callers: portalCallers(environment),
      groups,
      origin,
      people,
      tasks,
    }),
  )
  router.map(
    routes.google,
    createGoogleController({
      chooseAccount,
      credentials: googleCredentials(environment),
      domain,
      fake: dependencies.fakeGoogle,
      groups,
      origin,
      people,
      signedInUntil,
    }),
  )

  router.map(
    routes.tasks,
    createTasksController({ boards, checkMembership, domain, people, tasks }),
  )

  let renderSettings = createRenderSettings({
    administrators,
    boards,
    domain,
    host: new URL(origin).host,
    settingsChanges,
    tasks,
  })
  router.map(routes.settings, createSettingsController({ boards, renderSettings, settingsChanges }))
  router.map(
    routes.settings.boards,
    createBoardsController({ answers, boards, domain, renderSettings }),
  )
  router.map(
    routes.settings.admins,
    createAdministratorsController({ administrators, domain, renderSettings }),
  )

  return router
}
