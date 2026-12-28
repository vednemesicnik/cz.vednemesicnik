import { asyncContext } from 'remix/middleware/async-context'
import { compression } from 'remix/middleware/compression'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { staticFiles } from 'remix/middleware/static'
import { createRouter, type MiddlewareContext } from 'remix/router'

import authController from './actions/auth/controller.tsx'
import googleAuthController from './actions/auth/google/controller.tsx'
import controller from './actions/controller.tsx'
import customersController from './actions/customers/controller.tsx'
import invoicesController from './actions/invoices/controller.tsx'
import registryController from './actions/registry/controller.ts'
import settingsController from './actions/settings/controller.tsx'
import { sessionCookie } from './auth/session.server.ts'
import { MAX_SIGNATURE_BYTES } from './domain/public/settings-form.ts'
import { serveAssets } from './middleware/assets.server.ts'
import { loadAuth } from './middleware/auth.server.ts'
import { loadDocuments } from './middleware/documents.server.ts'
import { loadMail } from './middleware/mail.server.ts'
import { catchProblems } from './middleware/problems.server.tsx'
import { loadRegistry } from './middleware/registry.server.ts'
import { render } from './middleware/render.tsx'
import { loadRepository } from './middleware/repository.server.ts'
import { defaultSessionStorage, loadSignIns } from './middleware/sessions.server.ts'
import { loadSignatureFiles } from './middleware/signature-files.server.ts'
import { loadTheme } from './middleware/theme.server.ts'
import { takeArrival, takeToasts } from './middleware/toasts.server.ts'
import { routes } from './routes.ts'

/**
 * Exported for the type alone — `import type` never runs this module, and running it
 * would open the database and read the session secrets as a side effect. A controller
 * test builds its own stack, and this is what says which entries that stack owes.
 */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof formData>,
    ReturnType<typeof session>,
    ReturnType<typeof loadSignIns>,
    ReturnType<typeof loadAuth>,
    ReturnType<typeof loadRepository>,
    ReturnType<typeof loadDocuments>,
    ReturnType<typeof loadMail>,
    ReturnType<typeof loadRegistry>,
    ReturnType<typeof loadSignatureFiles>,
    ReturnType<typeof catchProblems>,
    ReturnType<typeof takeToasts>,
    ReturnType<typeof takeArrival>,
    ReturnType<typeof loadTheme>,
  ]
>

declare module 'remix/router' {
  interface RouterTypes {
    context: AppContext
  }
}

const sessionStore = defaultSessionStorage()

export const router = createRouter<AppContext>({
  /*
   * Ordering matters:
   *   - `logger()` outermost, so what it reports is the status and duration the
   *     browser actually saw, including a static file and including a refusal,
   *   - `compression()` above the static files rather than below, because the
   *     stylesheet and the fonts are the largest things this app sends,
   *   - fast exits next, so neither a static file nor a built module touches the
   *     session store — see `serveAssets`, where being downstream of `session()`
   *     cost the islands their hydration,
   *   - `formData()` before anything that reads a submitted body,
   *   - `session()` before `loadAuth()`, which resolves identity out of it, and before
   *     `loadSignIns()`, which is the same store read a second way,
   *   - `csrf()` after `session()`, whose store holds the token it compares against,
   *   - `asyncContext()` before `csrf()`, so `<CsrfField />` can reach the token
   *     without every page being handed it as a prop.
   *
   * The signature upload is the only file this app accepts, so its 500 kB cap is
   * enforced at the parser rather than after the bytes are already in memory. The
   * domain check re-applies it, because a domain rule should not depend on
   * middleware configuration to hold.
   */
  middleware: [
    logger(),
    compression(),
    staticFiles('./public', { index: false }),
    serveAssets(),
    render(),
    formData({ maxFileSize: MAX_SIGNATURE_BYTES, maxFiles: 1 }),
    session(sessionCookie, sessionStore),
    // The same object `session()` writes through, because they are two views of one table.
    loadSignIns(sessionStore),
    asyncContext(),
    csrf(),
    loadAuth(),
    loadRepository(),
    loadDocuments(),
    loadMail(),
    loadRegistry(),
    loadSignatureFiles(),
    // Last, so it wraps every controller — and inside `render()`, whose
    // `context.render` it needs to draw the refusal as a page.
    catchProblems(),
    // After `session()`, whose store it reads, and before the controllers, so the
    // message is cleared while the session can still be written back.
    takeToasts(),
    // Beside it, and for its reason: read while the session can still be written back.
    takeArrival(),
    // Reads only the request's own cookie header, so it needs nothing above it — but it
    // sits below the static-file middleware so an asset request still exits before it.
    loadTheme(),
  ],
})

router.map(routes, controller)
router.map(routes.auth, authController)
router.map(routes.auth.google, googleAuthController)
router.map(routes.invoices, invoicesController)
router.map(routes.customers, customersController)
router.map(routes.registry, registryController)
router.map(routes.settings, settingsController)
