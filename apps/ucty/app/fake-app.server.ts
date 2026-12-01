import { html } from 'remix/html-template'

import type { Environment } from './environment.server.ts'
import { routes } from './routes.ts'
import { createUcty, type Ucty } from './ucty.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createUcty`. The fakes of what the app calls — the
 * Google sign-in, the mail service — join it with the issues that make the app call them, each
 * with its switches on this page.
 */

export const CONTROLS_PATH = '/_fake'

export type FakeApp = {
  /** The controls and the app's first page, as absolute addresses. */
  addresses(): { app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
}

function controlsPage(): Response {
  let document = html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Fake app controls</title>
        <style>
          body {
            font:
              15px/1.5 system-ui,
              sans-serif;
            margin: 2rem auto;
            max-width: 48rem;
            padding: 0 1rem;
          }
        </style>
      </head>
      <body>
        <h1>Účty on fakes</h1>
        <p>A database in memory, gone when the process stops. No fake service yet.</p>
        <p><a href="${routes.home.href()}">The app</a></p>
      </body>
    </html>`
  return new Response(String(document), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says, and the controls in front of it.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let app: Ucty = await createUcty({ ...environment, DATABASE_PATH: ':memory:' })
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'

  return {
    addresses: () => ({
      app: new URL(routes.home.href(), origin).href,
      controls: new URL(CONTROLS_PATH, origin).href,
    }),
    close: () => app.close(),
    async fetch(request) {
      let { pathname } = new URL(request.url)
      if (pathname === CONTROLS_PATH) return controlsPage()
      if (pathname.startsWith(`${CONTROLS_PATH}/`))
        return new Response('Not Found', { status: 404 })
      return app.fetch(request)
    },
  }
}
