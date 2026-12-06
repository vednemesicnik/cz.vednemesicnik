import { fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { html } from 'remix/html-template'

import type { Environment } from './environment.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createSchuzky`. The fakes of what the app calls —
 * the Google sign-in, Calendar, People, Groups, the mail service — join it with the issues that
 * make the app call them, each with its switches on this page.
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
  return fakeControlsPage(
    'Schůzky',
    html`<h1>Schůzky on fakes</h1>
      <section>
        <h2>The app</h2>
        <p>A database in memory, gone when the process stops. No fake service yet.</p>
        <p><a href="${routes.home.href()}">Open the app</a></p>
      </section>`,
  )
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says, and the controls in front of it.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let app: Schuzky = await createSchuzky({ ...environment, DATABASE_PATH: ':memory:' })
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
      if (pathname.startsWith(`${CONTROLS_PATH}/`)) {
        return new Response('Not Found', { status: 404 })
      }
      return app.fetch(request)
    },
  }
}
