// The host: one Node server in front of the apps on this machine, the React Router web app
// in apps/web, Publikace in apps/publikace and Účty in apps/ucty, each by its hosts. Run
// directly by Node's type stripping.

import './server/default-node-env.ts'

import * as http from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequestListener } from '@remix-run/node-fetch-server'
import type { ServerBuild } from 'react-router'

import { appEnvironment } from './server/app-environment.ts'
import { ACCOUNTS_HOSTS, PUBLICATIONS_HOSTS } from './server/app-hosts.ts'
import {
  type AppRoute,
  createHostHandler,
} from './server/create-host-handler.ts'
import { createWebHandler } from './server/create-web-handler.ts'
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

// An app's own names (its folder, entry, export and variables) are what the app and the
// deployment call it; the host's code and log call it by an English name.
type AppEntry = {
  /** The entry's export the host calls. */
  exportName: string
  /** Its entry module under the folder's app/. */
  entry: string
  /** Its folder under apps/, and its `app` tag in Sentry. */
  folder: string
  hosts: ReadonlySet<string>
  /** Its name in the host's log. */
  name: string
  /** The prefix of its variables in this process. */
  prefix: string
}

const APPS: readonly AppEntry[] = [
  {
    entry: 'publikace.server.ts',
    exportName: 'createPublikace',
    folder: 'publikace',
    hosts: PUBLICATIONS_HOSTS,
    name: 'publications',
    prefix: 'PUBLIKACE_',
  },
  {
    entry: 'ucty.server.ts',
    exportName: 'createUcty',
    folder: 'ucty',
    hosts: ACCOUNTS_HOSTS,
    name: 'accounts',
    prefix: 'UCTY_',
  },
]

// An app's sources carry JSX, which Node's type stripping can't run. Its own loader from its
// own dependencies transforms only the module graph it loads, so the root needs no `remix` and
// nothing else in the process is transformed.
const loadApp = (app: AppEntry) => async () => {
  const appRequire = createRequire(
    new URL(`./apps/${app.folder}/package.json`, import.meta.url),
  )
  const { loadModule } = (await import(
    pathToFileURL(appRequire.resolve('remix/node-tsx/load-module')).href
  )) as { loadModule: (specifier: string, parent: URL) => Promise<unknown> }
  const appModule = (await loadModule(
    fileURLToPath(
      new URL(`./apps/${app.folder}/app/${app.entry}`, import.meta.url),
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
      app: app.folder,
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

const server = http.createServer(createRequestListener(handler, { protocol }))

const onListen = () => console.log(`[server] http://localhost:${port}`)

if (host) server.listen(port, host, onListen)
else server.listen(port, onListen)

registerShutdown({
  onShutdown: async () => {
    await Promise.all(hostedApps.map((app) => app.close()))
  },
  server,
})
