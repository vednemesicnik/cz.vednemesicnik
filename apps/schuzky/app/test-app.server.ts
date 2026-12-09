import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

import type { Environment } from './environment.server.ts'
import { createFakeMembership, type FakeGroup } from './fake-membership.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app as the suite drives it: on a database file of its own, a fake Google and a fake
 * membership service, with a browser that keeps cookies and follows no redirect.
 */

export const ORIGIN = 'http://127.0.0.1:44310'

export const DOMAIN = 'vednemesicnik.test'

export const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: DOMAIN,
  name: 'Marie Horáková',
}
export const JAKUB: FakeAccount = {
  email: 'jakub.novak@vednemesicnik.test',
  hostedDomain: DOMAIN,
  name: 'Jakub Novák',
}
export const EVA: FakeAccount = {
  email: 'eva.mala@vednemesicnik.test',
  hostedDomain: DOMAIN,
  name: 'Eva Malá',
}
export const PETR: FakeAccount = {
  email: 'petr.maly@external.test',
  hostedDomain: null,
  name: 'Petr Malý',
}

export const GROUPS: Readonly<Record<string, FakeGroup>> = {
  'vybor@vednemesicnik.test': { members: [JAKUB.email], name: 'Výbor spolku' },
  'redakcni-rada@vednemesicnik.test': { members: [], name: null },
}

/** Marie is the first administrator. */
export const ENVIRONMENT: Environment = {
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: DOMAIN,
  INITIAL_ADMIN_EMAIL: MARIE.email,
  NODE_ENV: 'test',
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>

/** Starts the app on a temporary database; `close()` removes it. */
export async function startTestApp(prefix: string) {
  let directory = await mkdtemp(join(tmpdir(), `schuzky-${prefix}-`))
  let databaseFile = join(directory, 'schuzky.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership(GROUPS)
  let app: Schuzky = await createSchuzky(
    { ...ENVIRONMENT, DATABASE_PATH: databaseFile },
    { checkMembership: membership.check, fakeGoogle: google },
  )

  return {
    app,
    browser: () => browserOf(app, google),
    async close() {
      await app.close()
      await rm(directory, { force: true, recursive: true })
    },
    databaseFile,
    google,
    membership,
  }
}

/** A browser with a cookie jar, following no redirect. */
export function browserOf(app: Schuzky, google: ReturnType<typeof createFakeGoogle>) {
  let jar = new Map<string, string>()

  function keep(response: Response): Response {
    for (let line of response.headers.getSetCookie()) {
      let [pair = '', ...attributes] = line.split(';')
      let separator = pair.indexOf('=')
      let name = pair.slice(0, separator).trim()
      let value = pair.slice(separator + 1).trim()
      let isGone =
        value === '' || attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute))
      if (isGone) jar.delete(name)
      else jar.set(name, value)
    }
    return response
  }

  function headers(extra: HeadersInit = {}): Headers {
    let all = new Headers(extra)
    if (jar.size > 0) {
      all.set('Cookie', [...jar].map(([name, value]) => `${name}=${value}`).join('; '))
    }
    return all
  }

  async function get(path: string): Promise<Response> {
    return keep(await app.fetch(new Request(new URL(path, ORIGIN), { headers: headers() })))
  }

  return {
    cookie: (name: string) => jar.get(name),
    forgetCookie: (name: string) => jar.delete(name),
    /** Puts a cookie into the jar as a response would, `name=value` with its attributes. */
    keepCookie: (line: string) => keep(new Response(null, { headers: { 'Set-Cookie': line } })),
    get,
    async post(
      path: string,
      fields: Record<string, string>,
      origin = ORIGIN,
      extra: Record<string, string> = {},
    ): Promise<Response> {
      let request = new Request(new URL(path, ORIGIN), {
        body: new URLSearchParams(fields),
        headers: headers({ ...extra, Origin: origin }),
        method: 'POST',
      })
      return keep(await app.fetch(request))
    },
    /** _Přihlásit se přes Google_ as `account`, and the return, as a browser follows them. */
    async signIn(account: FakeAccount | Error, redirectTo?: string): Promise<Response> {
      google.answerAs(account)
      await get(routes.signIn.href())
      let query = redirectTo === undefined ? '' : `?${new URLSearchParams({ redirectTo })}`
      let start = await get(`${routes.google.start.href()}${query}`)
      return get(start.headers.get('Location') ?? '')
    },
    /** The CSRF token of the page at `from`, as its forms carry it. */
    async csrfToken(from: string): Promise<string> {
      let html = await (await get(from)).text()
      return /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    },
  }
}
