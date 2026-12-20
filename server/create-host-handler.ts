import { constants } from 'node:zlib'
import { compression } from '@remix-run/compression-middleware'
import { createRouter } from '@remix-run/fetch-router'
import { type LoggerFunction, logger } from '@remix-run/logger-middleware'
import { staticFiles } from '@remix-run/static-middleware'

import { addDefaultCharset } from './add-default-charset.ts'
import { redirectFromOldHost } from './app-redirects.ts'
import type { FetchHandler } from './create-web-handler.ts'
import { refuseUnknownHost } from './refuse-unknown-host.ts'

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable'
const REVALIDATE_CACHE_CONTROL = 'public, max-age=0'

const isFingerprintedAsset = (relativePath: string) =>
  relativePath.startsWith('assets/')

/** An app the host serves beside the web: its hosts, and its handler. */
export type AppRoute = {
  fetch: FetchHandler
  hosts: ReadonlySet<string>
}

type HostHandlerOptions = {
  apps?: readonly AppRoute[]
  clientDirectory: string
  log?: LoggerFunction
  redirects?: ReadonlyMap<string, string>
  webHandler: FetchHandler
}

/**
 * Creates the host's request handler: each app for its hosts, and in front of the web app
 * what `react-router-serve` did.
 *
 * A request for a host an app has left is redirected to its new host before anything else. A
 * request for one of an app's hosts goes to that app as it came, since an app compresses,
 * serves its files and logs by itself. Of the rest, a host the web doesn't answer
 * gets 404 before anything else. Fingerprinted files under
 * `/assets` are cached for a year, the rest of the client build revalidates, everything
 * compressible is compressed, and only requests that reach the web app are logged, as morgan
 * logged them, though without the query.
 *
 * @param options.apps The apps beside the web (Publikace, Žádosti, Schůzky, Portál); a host of an app
 *   left out gets 404.
 * @param options.clientDirectory The web's client build (`apps/web/build/client`).
 * @param options.log Where access-log lines go; `console.log` when left out.
 * @param options.redirects Each host an app has left and its new host (`APP_REDIRECTS`); none
 *   when left out.
 * @param options.webHandler The web app, for every request no static file answers.
 * @returns The handler the Node server calls for each request.
 */
export function createHostHandler({
  apps = [],
  clientDirectory,
  log,
  redirects = new Map(),
  webHandler,
}: HostHandlerOptions): FetchHandler {
  const router = createRouter({
    defaultHandler: async ({ request }) =>
      addDefaultCharset(await webHandler(request)),
    middleware: [
      // Brotli at quality 4, Express's default: Node's own is 11, too costly per
      // request on one shared CPU.
      compression({
        brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } },
      }),
      refuseUnknownHost,
      staticFiles(clientDirectory, {
        cacheControl: IMMUTABLE_CACHE_CONTROL,
        filter: isFingerprintedAsset,
        index: false,
      }),
      staticFiles(clientDirectory, {
        cacheControl: REVALIDATE_CACHE_CONTROL,
        index: false,
      }),
      // The pathname without the query: sign-in and enrolment links carry their token
      // there, and morgan wrote it to the Fly log (log 0066).
      logger({
        colors: false,
        format: '%method %pathname %status %contentLength - %duration ms',
        log,
      }),
    ],
  })

  return async (request) => {
    const redirect = redirectFromOldHost(request, redirects)
    if (redirect) return redirect

    const { hostname } = new URL(request.url)
    const app = apps.find(({ hosts }) => hosts.has(hostname))
    return app ? app.fetch(request) : router.fetch(request)
  }
}
