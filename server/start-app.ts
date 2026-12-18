// No import beyond this file's neighbour, because the apps' typechecks read it too.
import type { AppEnvironment, AppEnvironmentResult } from './app-environment.ts'

/**
 * A running app as its entry returns it (`createPublikace` in
 * `apps/publikace/app/publikace.server.ts`, `createUcty` in `apps/ucty/app/ucty.server.ts`,
 * `createSchuzky` in `apps/schuzky/app/schuzky.server.ts`, `createPortal` in
 * `apps/portal/app/portal.server.ts`). Written out here so the host's
 * typecheck never reads an app's sources; each app's own typecheck holds its export to this
 * shape (`app/host-contract.test.ts`).
 */
export type RunningApp = {
  close(): Promise<void>
  fetch(request: Request): Promise<Response>
}

/**
 * Hands an unexpected error to the host's error tracking. `area` says which part of the app
 * it came from (`request`, `record`, `startup`…).
 */
export type ReportError = (error: unknown, area: string) => void

/** What the host gives an app beside its record. */
export type AppHost = {
  /**
   * Reaches a URL as `fetch` does, except that a URL on a host of an app in this process is
   * answered by that app in the process, never over the network (log 0170).
   */
  fetch?: typeof fetch
  reportError?: ReportError
}

/** An app's entry: rejects, with nothing left open, when its configuration is wrong. */
export type CreateApp = (
  environment: AppEnvironment,
  host?: AppHost,
) => Promise<RunningApp>

type StartAppOptions = {
  environment: AppEnvironmentResult
  fetch?: typeof fetch
  load: () => Promise<CreateApp>
  logError?: (message: string, error?: unknown) => void
  name: string
  reportError?: ReportError
}

/** An app behind the host: its handler, and what stops it. */
export type HostedApp = {
  close(): Promise<void>
  fetch(request: Request): Promise<Response>
}

const unavailable = () =>
  new Response('Service Unavailable', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 503,
  })

/**
 * Starts an app beside the web without the web or another app ever waiting on it.
 *
 * Its start migrates its database (and Publikace's tidies Drive), so it runs after the port
 * opens. A request for the app waits for the start; a start that was refused or rejected is
 * logged once, and the app's hosts answer 503 while the rest goes on. Only the start is
 * isolated: once running, the app shares the process with the others (log 0084).
 *
 * @param options.environment The app's record, or why the host refuses to start it.
 * @param options.fetch The host's fetch, handed to the app (`AppHost.fetch`).
 * @param options.load Imports the app's entry.
 * @param options.logError Where the reason a start failed goes; `console.error` by default.
 * @param options.name The app's name in the log, `publikace`, `ucty`, `schuzky` or `portal`.
 * @param options.reportError The host's error tracking: a failed start, and everything the app
 *   reports once running. Nothing by default.
 */
export function startApp({
  environment,
  fetch,
  load,
  logError = console.error,
  name,
  reportError = () => {},
}: StartAppOptions): HostedApp {
  const started: Promise<RunningApp | null> =
    environment.refusal !== null
      ? Promise.resolve().then(() => {
          logError(`[${name}] not started: ${environment.refusal}`)
          reportError(
            new Error(`${name} not started: ${environment.refusal}`),
            'startup',
          )
          return null
        })
      : load()
          .then((createApp) =>
            createApp(environment.environment, { fetch, reportError }),
          )
          .catch((error: unknown) => {
            logError(`[${name}] the start failed:`, error)
            reportError(error, 'startup')
            return null
          })

  return {
    async close() {
      const app = await started
      await app?.close()
    },
    async fetch(request) {
      const app = await started
      return app ? app.fetch(request) : unavailable()
    },
  }
}
