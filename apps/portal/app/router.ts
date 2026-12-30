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
import { createRouter, type MiddlewareContext, type RequestContext } from 'remix/router'
import { readForm } from '@vednemesicnik/server-kit/middleware/read-form.server.ts'
import { referrerPolicy } from '@vednemesicnik/server-kit/middleware/referrer-policy.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'
import { serveManual } from '@vednemesicnik/server-kit/middleware/serve-manual.server.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import createHomeController from './actions/controller.tsx'
import createLinksController from './actions/links/controller.ts'
import { createRenderLinks } from './actions/links/render-links.tsx'
import createGoogleController from './actions/google/controller.tsx'
import createAdminsController from './actions/settings/admins/controller.ts'
import createSettingsController from './actions/settings/controller.tsx'
import { createRenderSettings } from './actions/settings/render-settings.tsx'
import createSectionsController from './actions/settings/sections/controller.ts'
import type { Assets } from './assets.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { provideGroups } from './auth/membership.server.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
} from './auth/session.server.ts'
import { createLinkStore } from './data/links.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { createSectionStore } from './data/sections.server.ts'
import { ADMINISTRATOR_FIELD } from './domain/settings-fields.ts'
import { now } from './domain/time.ts'
import {
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
} from './environment.server.ts'
import { loadPerson, signInRedirect } from './middleware/auth.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { routes } from './routes.ts'
import type { WaitingFor } from './sources/waiting.server.ts'

/* The largest form Portál reads: a link, whose address of 2 000 characters, label of 80 and
   description of 160 take up to 12 bytes each once URL-encoded, with room to spare. */
const FORM_MAX_SIZE = 64 * 1024

/* The app's `static/` folder, whichever directory the process was started in: the manual's. */
const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

/**
 * The answer to a form whose CSRF token did not hold: a bare 403 for somebody signed in, and the
 * sign-in page for anybody else, whose token went with the session.
 */
function refusedForm(context: RequestContext): Response | Promise<Response> {
  if (context.get(Auth)?.ok === true) return new Response('Forbidden', { status: 403 })
  return signInRedirect(context)
}

/** The context every controller sees. */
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
  /** What the sources say waits for an address (`architecture.md` § Sources). */
  waitingFor: WaitingFor
}

/** The app's router, on what `createPortal` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let { database, environment } = dependencies
  let origin = appOrigin(environment)
  let domain = authorizedDomain(environment)
  let signedInUntil = createSignedInUntilCookie(environment)
  let chooseAccount = createChooseAccountCookie(environment)
  let administrators = createAdministratorStore(database, { changeField: ADMINISTRATOR_FIELD })
  let settingsChanges = createSettingsChangeStore(database)
  let people = createPeopleStore(database)
  let sections = createSectionStore(database)
  let links = createLinkStore(database)
  let answers = createGroupAnswers(dependencies.checkMembership, now)
  let groups = { answers, sections }

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a refusal and a static file included; Google's callback and the sign-in lose their
     *     query there,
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
     *   - `provideGroups()` beside it, for the overview's sections.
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
      provideRunningVersion(runningVersion(environment, 'portal')),
      readForm({ maxTotalSize: FORM_MAX_SIZE }),
      session(createSessionCookie(environment), createSessionStorage(database)),
      loadPerson({ administrators, people }, { origin, signedInUntil }),
      provideGroups(groups),
      csrf({
        // Behind a TLS-terminating proxy the request's own URL says `http:`.
        origin,
        /* A form sent after the session ended has lost its token with it: somebody not signed
           in is sent back where they can start again rather than shown a bare 403. */
        onError: (_reason, context) => refusedForm(context as RequestContext),
      }),
    ],
  })

  router.map(
    routes,
    createHomeController({
      chooseAccount,
      domain,
      links,
      signedInUntil,
      waitingFor: dependencies.waitingFor,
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
    routes.links,
    createLinksController({ links, renderLinks: createRenderLinks({ links }) }),
  )

  let renderSettings = createRenderSettings({
    administrators,
    answers,
    domain,
    links,
    sections,
    settingsChanges,
  })
  router.map(
    routes.settings,
    createSettingsController({ renderSettings, sections, settingsChanges }),
  )
  router.map(
    routes.settings.sections,
    createSectionsController({ answers, domain, links, renderSettings, sections }),
  )
  router.map(
    routes.settings.admins,
    createAdminsController({ administrators, domain, renderSettings }),
  )

  return router
}
