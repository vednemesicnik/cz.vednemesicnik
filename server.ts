// The host: one Node server in front of the apps on this machine, the React Router web app
// in apps/web, Publikace in apps/publikace, Žádosti in apps/zadosti, Schůzky in apps/schuzky,
// Portál in apps/portal, Úkoly in apps/ukoly and Fakturace in apps/fakturace, each by its hosts.
// Run directly by Node's type stripping.

import './server/default-node-env.ts'

import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { serve } from '@remix-run/node-fetch-server'
import type { ServerBuild } from 'react-router'

import { appEnvironment } from './server/app-environment.ts'
import {
  FAKTURACE_HOSTS,
  PORTAL_HOSTS,
  PUBLIKACE_HOSTS,
  SCHUZKY_HOSTS,
  UKOLY_HOSTS,
  ZADOSTI_HOSTS,
} from './server/app-hosts.ts'
import {
  type AppRoute,
  createHostHandler,
} from './server/create-host-handler.ts'
import { createWebHandler } from './server/create-web-handler.ts'
import { createEventStreams } from './server/event-streams.ts'
import { registerShutdown } from './server/register-shutdown.ts'
import { createAppErrorReporter } from './server/report-app-error.ts'
import { type CreateApp, type HostedApp, startApp } from './server/start-app.ts'

const port = Number.parseInt(process.env.PORT ?? '3000', 10)
const host = process.env.HOST

// The web reads the documents committed with it from DOCUMENTS_PATH, or from its working
// directory, which is apps/web only in development. This process runs from the root.
process.env.DOCUMENTS_PATH ??= fileURLToPath(
  new URL('./apps/web/documents', import.meta.url),
)

// A URL rather than a static import, so typechecking doesn't need a build.
const buildUrl = new URL('./apps/web/build/server/index.js', import.meta.url)
const build = (await import(buildUrl.href)) as ServerBuild

const webHandler = createWebHandler(build, process.env.NODE_ENV)

type AppEntry = {
  /** Its entry module under the folder's app/. */
  entry: string
  /** The entry's export the host calls. */
  exportName: string
  hosts: ReadonlySet<string>
  /** Its folder under apps/, its name in the log and its `app` tag in Sentry. */
  name: string
  /** The prefix of its variables in this process. */
  prefix: string
}

const APPS: readonly AppEntry[] = [
  {
    entry: 'publikace.server.ts',
    exportName: 'createPublikace',
    hosts: PUBLIKACE_HOSTS,
    name: 'publikace',
    prefix: 'PUBLIKACE_',
  },
  {
    entry: 'zadosti.server.ts',
    exportName: 'createZadosti',
    hosts: ZADOSTI_HOSTS,
    name: 'zadosti',
    prefix: 'ZADOSTI_',
  },
  {
    entry: 'schuzky.server.ts',
    exportName: 'createSchuzky',
    hosts: SCHUZKY_HOSTS,
    name: 'schuzky',
    prefix: 'SCHUZKY_',
  },
  {
    entry: 'portal.server.ts',
    exportName: 'createPortal',
    hosts: PORTAL_HOSTS,
    name: 'portal',
    prefix: 'PORTAL_',
  },
  {
    entry: 'ukoly.server.ts',
    exportName: 'createUkoly',
    hosts: UKOLY_HOSTS,
    name: 'ukoly',
    prefix: 'UKOLY_',
  },
  {
    entry: 'fakturace.server.ts',
    exportName: 'createFakturace',
    hosts: FAKTURACE_HOSTS,
    name: 'fakturace',
    prefix: 'FAKTURACE_',
  },
]

// An app's sources carry JSX, which Node's type stripping can't run. Its own loader from its
// own dependencies transforms only the module graph it loads, so the root needs no `remix` and
// nothing else in the process is transformed.
const loadApp = (app: AppEntry) => async () => {
  const appRequire = createRequire(
    new URL(`./apps/${app.name}/package.json`, import.meta.url),
  )
  const { loadModule } = (await import(
    pathToFileURL(appRequire.resolve('remix/node-tsx/load-module')).href
  )) as { loadModule: (specifier: string, parent: URL) => Promise<unknown> }
  const appModule = (await loadModule(
    fileURLToPath(
      new URL(`./apps/${app.name}/app/${app.entry}`, import.meta.url),
    ),
    new URL(import.meta.url),
  )) as Record<string, CreateApp>

  return appModule[app.exportName]
}

// Started now and awaited by each app's requests only: a start runs on later ticks, so the port
// below opens for the web first, and an app that fails to start fails alone.
const hostedApps: (AppRoute & HostedApp)[] = APPS.map((app) => {
  const { close, fetch } = startApp({
    environment: appEnvironment(app.prefix, process.env),
    load: loadApp(app),
    name: app.name,
    reportError: createAppErrorReporter({
      app: app.name,
      commit: process.env[`${app.prefix}COMMIT`],
      version: process.env[`${app.prefix}VERSION`],
    }),
  })
  return { close, fetch, hosts: app.hosts }
})

const handler = createHostHandler({
  apps: hostedApps,
  clientDirectory: fileURLToPath(
    new URL('./apps/web/build/client', import.meta.url),
  ),
  webHandler,
})

// The Fly proxy speaks plain HTTP to the machine, but the browser's Origin is the public
// one. Taking the protocol from BASE_URL (checked by the build import above) lets React
// Router's action origin check match without trusting X-Forwarded-* headers.
const protocol = new URL(String(process.env.BASE_URL)).protocol

// Kept so that a stop ends them at once rather than waiting for them until the grace period.
const eventStreams = createEventStreams()

const server = await serve({
  fetch: async (request) => eventStreams.track(await handler(request)),
  hostname: host,
  port,
  protocol,
})

console.log(`[server] http://localhost:${server.port}`)

registerShutdown({
  onShutdown: async () => {
    eventStreams.end()
    // Every app finishes closing before the exit, even when another one's close rejects.
    const closed = await Promise.allSettled(
      hostedApps.map((app) => app.close()),
    )
    const failures = closed.flatMap((result) =>
      result.status === 'rejected' ? [result.reason] : [],
    )
    if (failures.length === 1) throw failures[0]
    if (failures.length > 1)
      throw new AggregateError(failures, 'apps failed to close')
  },
  server,
})
