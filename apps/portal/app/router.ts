import { constants } from 'node:zlib'
import { asyncContext } from 'remix/middleware/async-context'
import { compression } from 'remix/middleware/compression'
import { logger } from 'remix/middleware/logger'
import { createRouter, type MiddlewareContext } from 'remix/router'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'

import createHomeController from './actions/controller.tsx'
import type { Assets } from './assets.ts'
import type { Environment } from './environment.server.ts'
import { releaseGate } from './middleware/release-gate.server.ts'
import { routes } from './routes.ts'

/** The context every controller sees. */
export type AppContext = MiddlewareContext<[ReturnType<typeof logger>, ReturnType<typeof render>]>

declare module 'remix' {
  // Only an interface merges with Remix's own `RouterTypes`; a type alias would clash with it.
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  assets: Assets
  environment: Environment
}

/** The app's router, on the assets and the configuration `createPortal` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logger()` outermost, so what it reports is the status and duration the browser saw, a
     *     refusal and a static file included; it logs the path and query as they are, so the
     *     first route with a secret in its URL (Google's callback, a shared guide's
     *     `/shared/{key}`) takes the kit's redacting `logRequests()` instead,
     *   - `releaseGate()` right under it, so in production nothing of the app answers, not even
     *     a file,
     *   - `compression()` above the files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `serveFavicons()` and `serveAssets()` — so a file request reaches
     *     nothing below; `serveAssets()` also leaves the assets in the context,
     *   - `asyncContext()` above `render()`, so every page drawn reaches its stylesheet and
     *     script entry.
     */
    middleware: [
      logger(),
      releaseGate(dependencies.environment),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      serveFavicons(),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
    ],
  })

  router.map(routes, createHomeController())

  return router
}
