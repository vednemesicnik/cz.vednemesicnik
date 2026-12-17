import { type FetchServer, serve } from 'remix/node-fetch-server'

import type { Environment } from '../environment.ts'

/*
 * An app served alone, on a developer's machine: its own `server.ts` (`pnpm app:dev`,
 * `pnpm app:start`) and its fake (`pnpm app:fake`). The repository's host serves the apps in
 * production and handles their signals itself, so nothing here runs there.
 */

/** What an app served alone hands the server: its handler and what closes it. */
export type AloneApp = {
  close(): Promise<void>
  fetch(request: Request): Promise<Response>
}

type ServeAloneOptions = {
  hostname?: string
  port: number
  trustProxy?: boolean
}

/** The port from `PORT`, or the app's own, so that two apps run side by side. */
export function listenPort(environment: Environment, fallback: number): number {
  return environment.PORT ? Number.parseInt(environment.PORT, 10) : fallback
}

/**
 * Serves the app until the process gets SIGINT or SIGTERM.
 *
 * @returns The server, once it listens.
 */
export async function serveAlone(app: AloneApp, options: ServeAloneOptions): Promise<FetchServer> {
  let server = await serve({ fetch: (request) => app.fetch(request), ...options })
  let shutdown = stopOnce(server, app, (code) => process.exit(code))
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  return server
}

/**
 * The stop of a server alone: every connection closes at once, since nobody but the developer
 * waits on it, then the app, then the process. A second signal joins the stop under way.
 *
 * @param exit Ends the process, with 0 even when a close failed, since the failure is logged.
 */
export function stopOnce(
  server: Pick<FetchServer, 'stop'>,
  app: Pick<AloneApp, 'close'>,
  exit: (code: number) => void,
): () => Promise<void> {
  let stopping: Promise<void> | undefined
  return () => {
    stopping ??= server
      .stop(true)
      .catch(console.error)
      .then(() => app.close())
      .catch(console.error)
      .finally(() => exit(0))
    return stopping
  }
}
