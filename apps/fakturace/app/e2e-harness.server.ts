import { session } from 'remix/middleware/session'
import { createRouter, type Router } from 'remix/router'
import { Session } from 'remix/session'

import type { StoredEditor } from './auth/session.server.ts'
import type { InvoiceRepository } from './data/invoice-repository.ts'

/**
 * Stands the whole app up for a browser to drive.
 *
 * The server suite calls `router.fetch` and asserts on the `Response`. That is the
 * server's half of a request, and it cannot see the browser's half: hydration, an
 * intercepted navigation, a form that submits without its body. An e2e check can — and what
 * it has to drive is the **composed** `app/router.ts`, because the middleware ordering in
 * that file is part of what is under test. A router rebuilt here would be a different app
 * that happens to answer the same URLs.
 *
 * Everything below is the smallest set of things that stops that router from reaching for
 * the real world: an in-memory database instead of `db/fakturace.sqlite`, an allowlist
 * instead of Google, and a session minted here instead of a sign-in nobody can automate.
 */

/** In the allowlist and on the person's row, so the two agree about who is signed in. */
const EDITOR = { displayName: 'Jméno Editora', email: 'editor@vednemesicnik.test' }

export type AppHarness = {
  /**
   * What `createTestServer` wants.
   *
   * Typed off the framework's `Router` rather than off `app/router.ts`, whose type would
   * have to be named through `typeof import(...)` — the only form that does not also import
   * the module, and one `consistent-type-imports` forbids.
   */
  handler: Router['fetch']
  /** The seeded store, for reading the fixture ids a flow needs to act on. */
  repository: InvoiceRepository
  /** Handed to `page.context().addCookies(...)`, which is how the browser gets past SSO. */
  signInCookie: { name: string; value: string }
}

/**
 * Opens the app on an in-memory database and returns a signed-in browser's cookie.
 *
 * Call once per test file. The database, the session store and the router are process-wide
 * singletons, so a second call would hand back the same three things and a second editor.
 */
export async function startApp(): Promise<AppHarness> {
  /*
   * Set before the imports below, and the reason those imports are dynamic: `app/router.ts`
   * calls `defaultSessionStorage()` at module scope — which opens the database — and builds
   * the authorization policy in `loadAuth()`'s default argument at the same moment. A value
   * import at the top of this file would hoist past these four lines and get the real
   * database and a policy that lets nobody in.
   */
  process.env.DATABASE_PATH = ':memory:'
  process.env.AUTHORIZATION_MODE = 'allowlist'
  process.env.AUTHORIZED_DOMAIN = 'vednemesicnik.test'
  process.env.AUTHORIZED_EDITORS = `${EDITOR.email}=${EDITOR.displayName}`

  /*
   * Nothing else needs setting. `remix test` runs with `NODE_ENV=test`, and outside
   * production every mode in `.env.example` already defaults to `local` and the store
   * already seeds itself with the demo fixtures — which is where the invoices and customers
   * a flow acts on come from.
   */
  let { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY, sessionCookie } =
    await import('./auth/session.server.ts')
  let { prepareDefaultDatabase } = await import('./middleware/database.server.ts')
  let { defaultRepository } = await import('./middleware/repository.server.ts')
  let { defaultSessionStorage } = await import('./middleware/sessions.server.ts')
  let { router } = await import('./router.ts')

  await prepareDefaultDatabase()
  let repository = defaultRepository()

  // Through the same call the Google callback makes, so the editor is a row the
  // app would recognise rather than a shape only this file believes in.
  let person = await repository.recordSignIn(
    EDITOR.email,
    EDITOR.displayName,
    Temporal.Now.instant(),
  )

  /*
   * Signed in through the same middleware the app reads the session with, so the cookie is
   * whatever that middleware writes and nothing here knows its shape.
   */
  let signIn = createRouter({ middleware: [session(sessionCookie, defaultSessionStorage())] })
  signIn.get('/sign-in', (context) => {
    context.get(Session).set(EDITOR_SESSION_KEY, {
      // Inside the TTL, so `loadAuth` answers from the session instead of re-checking the
      // allowlist on every request.
      authorizedUntil: Date.now() + AUTHORIZATION_TTL_MS,
      displayName: person.displayName,
      email: person.email,
      id: person.id,
    } satisfies StoredEditor)
    return new Response()
  })

  let signedIn = await signIn.fetch(new Request('http://localhost/sign-in'))
  let setCookie = signedIn.headers.get('Set-Cookie')
  if (setCookie === null) throw new Error('the session middleware wrote no cookie to sign in with')

  return {
    handler: router.fetch,
    repository,
    signInCookie: toCookiePair(setCookie),
  }
}

/**
 * The `name=value` out of a `Set-Cookie` line.
 *
 * Playwright takes the pair and its own `url`, and works out the rest; the attributes the
 * app signs the cookie with — `Max-Age`, `Path`, `HttpOnly`, `SameSite` — are the server's
 * side of a header the browser has already accepted by the time a test starts.
 */
function toCookiePair(setCookie: string): { name: string; value: string } {
  let [pair = ''] = setCookie.split(';')
  let separator = pair.indexOf('=')
  if (separator === -1) throw new Error(`the session cookie is not a name=value pair: ${pair}`)

  return { name: pair.slice(0, separator), value: pair.slice(separator + 1) }
}
