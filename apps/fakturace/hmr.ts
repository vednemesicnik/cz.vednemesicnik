import * as http from 'node:http'

import { createFetchProxy } from 'remix/fetch-proxy'
import { createRequestListener } from 'remix/node-fetch-server'
import { createHmrReadyFetch, run } from 'remix/node-hmr'

const hmrProxyPort = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 44600
const hmrEventPort = process.env.HMR_PORT
  ? Number.parseInt(process.env.HMR_PORT, 10)
  : hmrProxyPort + 1
const appPort = process.env.APP_PORT ? Number.parseInt(process.env.APP_PORT, 10) : hmrEventPort + 1

/*
 * The child is `server.ts` unchanged — the same file `dev` and `start` run. `node-tsx` is
 * what lets it be TypeScript at all; `remix/component-hmr/node` is what lets a changed component be
 * swapped into the running server instead of restarting it.
 */
const hmrRunner = run('server.ts', {
  env: {
    ...process.env,
    PORT: String(appPort),
    HMR_PROXY_PORT: String(hmrProxyPort),
  },
  nodeArgs: ['--import', 'remix/node-tsx', '--import', 'remix/component-hmr/node'],
  browserHmrChannel: { port: hmrEventPort },
})

/*
 * The address in the browser belongs to this process rather than to the app, so that a
 * restart is not something the reader has to notice: `createHmrReadyFetch` holds a request
 * until the current child is ready instead of forwarding it to a port that is between two
 * generations of `server.ts`.
 */
const server = http.createServer(
  createRequestListener(
    createHmrReadyFetch(
      hmrRunner,
      createFetchProxy(`http://127.0.0.1:${appPort}`, {
        xForwardedHeaders: true,
      }),
    ),
  ),
)

server.listen(hmrProxyPort, '127.0.0.1')

let shuttingDown = false

function shutdown() {
  if (shuttingDown) {
    return
  }

  shuttingDown = true
  server.close(() => hmrRunner.close().finally(() => process.exit(0)))
  server.closeAllConnections()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
