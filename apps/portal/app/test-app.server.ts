import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

import type { Environment } from './environment.server.ts'
import { FAKE_ACCOUNTS, FAKE_DOMAIN, FAKE_GROUPS } from './fake-app.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { createPortal, type Portal } from './portal.server.ts'
import { routes } from './routes.ts'

/*
 * The app as the suite drives it: on a database file of its own, the fake Google and the fake
 * membership script of the fake app, with a browser that keeps cookies and follows no redirect.
 */

export const ORIGIN = 'http://127.0.0.1:44410'

export const DOMAIN = FAKE_DOMAIN

/** The first administrator, in every group. */
export const MARIE: FakeAccount = FAKE_ACCOUNTS.administrator
/** In `vsichni@` only. */
export const JANA: FakeAccount = FAKE_ACCOUNTS.member
/** In `sefredaktorstvo@` only. */
export const TOMAS: FakeAccount = FAKE_ACCOUNTS.editor
/** On the domain, in no group. */
export const EVA: FakeAccount = FAKE_ACCOUNTS.outsider
/** Not on the domain. */
export const PETR: FakeAccount = FAKE_ACCOUNTS.personal

export const ENVIRONMENT: Environment = {
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: DOMAIN,
  INITIAL_ADMIN_EMAIL: MARIE.email,
  NODE_ENV: 'test',
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>

/** Starts the app on a temporary database; `close()` removes it. */
export async function startTestApp(prefix: string) {
  let directory = await mkdtemp(join(tmpdir(), `portal-${prefix}-`))
  let databaseFile = join(directory, 'portal.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership(FAKE_GROUPS)
  let calls: { email: string; group: string }[] = []
  let app: Portal = await createPortal(
    { ...ENVIRONMENT, DATABASE_PATH: databaseFile },
    {
      checkMembership: (email, group) => {
        calls.push({ email, group })
        return membership.check(email, group)
      },
      fakeGoogle: google,
    },
  )

  return {
    app,
    browser: () => browserOf(app, google),
    /** Every question the app put to the membership script, in order. */
    calls,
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
export function browserOf(app: Portal, google: ReturnType<typeof createFakeGoogle>) {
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
    /** Sends `fields` as a form; a list is a field the form repeats. */
    async post(
      path: string,
      fields: Record<string, string | readonly string[]>,
      origin = ORIGIN,
      extra: Record<string, string> = {},
    ): Promise<Response> {
      let body = new URLSearchParams()
      for (let [name, value] of Object.entries(fields)) {
        for (let one of typeof value === 'string' ? [value] : value) body.append(name, one)
      }
      let request = new Request(new URL(path, ORIGIN), {
        body,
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

/**
 * The page with `tied`'s non-breaking spaces as plain ones and every `EmailAddress` whole, so
 * that a test finds an address, or proves it is not there, by its text.
 */
export async function textOf(response: Response | Promise<Response>): Promise<string> {
  return (await (await response).text())
    .replaceAll('\u00a0', ' ')
    .replace(/<wbr\s*\/?>(?:<span[^>]*>(?=@))?/g, '')
}
