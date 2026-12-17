import type { Environment } from '../environment.ts'
import { type AloneApp, listenPort, serveAlone } from './serve-alone.server.ts'

type DevelopmentAddress = {
  /** Whether `remix/node-hmr` supervises the process. */
  isHmr: boolean
  /** The port the server listens on. */
  port: number
  /** The port a person opens: the HMR proxy's when there is one. */
  printedPort: number
}

/**
 * Where an app's own `server.ts` listens. `remix/node-hmr` sets `REMIX_NODE_HMR` and
 * `HMR_PROXY_PORT` for the process it supervises: the server then listens behind the proxy that
 * holds it, and the proxy's port is the address a person uses.
 */
export function developmentAddress(
  environment: Environment,
  defaultPort: number,
): DevelopmentAddress {
  let port = listenPort(environment, defaultPort)
  let proxyPort = environment.HMR_PROXY_PORT
  return {
    isHmr: environment.REMIX_NODE_HMR === '1',
    port,
    printedPort: proxyPort ? Number.parseInt(proxyPort, 10) : port,
  }
}

/**
 * Serves an app alone for `pnpm app:dev` and `pnpm app:start`, behind the HMR proxy when there
 * is one, and tells the proxy once it listens.
 *
 * @param defaultPort The app's own port, unless `PORT` names another.
 */
export async function serveForDevelopment(
  app: AloneApp,
  environment: Environment,
  defaultPort: number,
): Promise<void> {
  let address = developmentAddress(environment, defaultPort)
  await serveAlone(app, { port: address.port, trustProxy: address.isHmr })

  if (address.isHmr) {
    let nodeHmr = await import('remix/node-hmr/runtime')
    nodeHmr.emitServerReady()
  }

  console.log(`Server listening on http://localhost:${address.printedPort}`)
}
