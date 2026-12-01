import { fileURLToPath } from 'node:url'
import { constants } from 'node:zlib'
import { asyncContext } from 'remix/middleware/async-context'
import { compression } from 'remix/middleware/compression'
import { logger } from 'remix/middleware/logger'
import { staticFiles } from 'remix/middleware/static'
import { createRouter, type MiddlewareContext } from 'remix/router'

import createHomeController from './actions/controller.tsx'
import type { Assets } from './assets.ts'
import type { Environment } from './environment.server.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { releaseGate } from './middleware/release-gate.server.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { routes } from './routes.ts'

/* `favicon.svg` and the like, from the app's folder whichever directory the process started in. */
const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url))

/** The context every controller sees. */
export type AppContext = MiddlewareContext<[ReturnType<typeof logger>, ReturnType<typeof render>]>

declare module 'remix' {
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  assets: Assets
  environment: Environment
}

/** The app's router, on the assets and the configuration `createUcty` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logger()` outermost, so what it reports is the status and duration the browser saw, a
     *     refusal and a static file included; it logs the query as it is, so a route with a
     *     secret in it (Google's callback) needs a redacting logger, as Publikace's
     *     `logRequests()`,
     *   - `releaseGate()` next, so that in production nothing below it answers, not even a file,
     *   - `compression()` above the static files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `staticFiles()` and `serveAssets()` — so a file request reaches
     *     nothing a page uses; `serveAssets()` also leaves the assets in the context,
     *   - `asyncContext()` above `render()`, so every page drawn reaches its stylesheet and
     *     script entry.
     */
    middleware: [
      logger(),
      releaseGate(dependencies.environment),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      staticFiles(PUBLIC_DIR, { index: false }),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
    ],
  })

  router.map(routes, createHomeController())

  return router
}
