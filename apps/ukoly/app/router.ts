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
}

/** The app's router, on what `createUkoly` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logger()` outermost, so what it reports is the status and duration the browser saw, a
     *     refusal and a static file included; it logs the path and query as they are, so the
     *     first route with a secret in its URL (Google's callback) takes the kit's redacting
     *     `logRequests()` instead,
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
