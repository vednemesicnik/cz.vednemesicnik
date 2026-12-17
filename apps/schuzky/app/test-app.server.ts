import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

import { createFakeRequestStatus } from './accounts/fake-request-status.server.ts'
import { createFakeConsent } from './app-account/fake-consent.server.ts'
import { createFakeCalendar } from './calendar/fake-calendar.server.ts'
import { createFakeCalendars } from './calendar/fake-calendars.server.ts'
import {
  createFakeDirectory,
  FAKE_DIRECTORY,
  FAKE_INVITABLE_GROUPS,
} from './directory/fake-directory.server.ts'
import type { Environment } from './environment.server.ts'
import {
  createFakeMembership,
  type FakeGroup,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import type { JobKey } from './jobs/jobs.ts'
import { createFakeNotices } from './mail/fake-notices.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app as the suite drives it: on a database file of its own, a fake Google with a fake consent
 * for the app's account, a fake membership service, a fake directory, a fake mail line, a fake calendar and a fake Účty, with a browser that
 * keeps cookies and follows no redirect.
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

/** The one account the app may work as. */
export const APP_ACCOUNT = `schuzky.app@${DOMAIN}`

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
  let consent = createFakeConsent(APP_ACCOUNT)
  let membership = createFakeMembership(GROUPS)
  let fakeDirectory = createFakeDirectory(FAKE_DIRECTORY, DOMAIN)
  let notices = createFakeNotices()
  let sharedCalendars = createFakeCalendars()
  let calendar = createFakeCalendar({ accessTo: sharedCalendars.accessTo })
  let ucty = createFakeRequestStatus()
  let failingJobs = new Set<JobKey>()
  let errors: { area: string; error: unknown }[] = []
  let app: Schuzky = await createSchuzky(
    { ...ENVIRONMENT, DATABASE_PATH: databaseFile },
    {
      askRequestStatus: ucty.ask,
      calendar: calendar.calendar,
      checkMembership: membership.check,
      directory: fakeDirectory.directory,
      failsJob: (job) => failingJobs.has(job),
      fakeConsent: consent,
      fakeGoogle: google,
      invitableGroups: FAKE_INVITABLE_GROUPS,
      listCalendars: sharedCalendars.list,
      reportError: (error, area) => errors.push({ area, error }),
      sendNotice: notices.send,
      unpickedCalendar: sharedCalendars.unpicked,
    },
  )

  return {
    app,
    browser: () => browserOf(app, google),
    calendar,
    async close() {
      await app.close()
      await rm(directory, { force: true, recursive: true })
    },
    consent,
    databaseFile,
    directory: fakeDirectory,
    /** What the app handed its error tracking. */
    errors,
    /** The background jobs that fail while they are in it. */
    failingJobs,
    google,
    membership,
    notices,
    /** The calendars shared with the app's account. */
    sharedCalendars,
    ucty,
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
