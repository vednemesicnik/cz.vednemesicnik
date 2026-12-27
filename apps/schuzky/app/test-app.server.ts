import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createTestBrowser,
  type TestBrowser,
  textOf,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createFakeMembership,
  type FakeGroup,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import { createFakeRequestStatus } from './accounts/fake-request-status.server.ts'
import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { createFakeCalendar } from './calendar/fake-calendar.server.ts'
import { createFakeCalendars } from './calendar/fake-calendars.server.ts'
import {
  createFakeDirectory,
  FAKE_DIRECTORY,
  FAKE_INVITABLE_GROUPS,
} from './directory/fake-directory.server.ts'
import type { Environment } from './environment.server.ts'
import type { JobKey } from './jobs/jobs.ts'
import { createFakeNotices } from './mail/fake-notices.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app as the suite drives it: on a database file of its own, a fake Google with a fake consent
 * for the app's account, a fake membership service, a fake directory, a fake mail line, a fake calendar and a fake Žádosti, with a browser that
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

/**
 * Starts the app on a temporary database; `close()` removes it.
 *
 * @param environment Variables over `ENVIRONMENT`, such as Portál's secret.
 */
export async function startTestApp(prefix: string, environment: Environment = {}) {
  let directory = await mkdtemp(join(tmpdir(), `schuzky-${prefix}-`))
  let databaseFile = join(directory, 'schuzky.sqlite')
  let google = createFakeGoogle(MARIE)
  let consent = createFakeAccountConsent(APP_ACCOUNT)
  let membership = createFakeMembership(GROUPS)
  let askedGroups: string[] = []
  let fakeDirectory = createFakeDirectory(FAKE_DIRECTORY, DOMAIN)
  let notices = createFakeNotices()
  let sharedCalendars = createFakeCalendars()
  let calendar = createFakeCalendar({ accessTo: sharedCalendars.accessTo })
  let zadosti = createFakeRequestStatus()
  let failingJobs = new Set<JobKey>()
  let errors: { area: string; error: unknown }[] = []
  let app: Schuzky = await createSchuzky(
    { ...ENVIRONMENT, ...environment, DATABASE_PATH: databaseFile },
    {
      askRequestStatus: zadosti.ask,
      calendar: calendar.calendar,
      checkMembership: (email, group) => {
        askedGroups.push(group)
        return membership.check(email, group)
      },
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
    /** Every group the membership service was asked about, in order. */
    askedGroups,
    membership,
    notices,
    /** The calendars shared with the app's account. */
    sharedCalendars,
    zadosti,
  }
}

/** A browser with a cookie jar, following no redirect, that signs in through the fake Google. */
export function browserOf(app: Schuzky, google: ReturnType<typeof createFakeGoogle>): TestBrowser {
  return createTestBrowser({
    fetch: (request) => app.fetch(request),
    origin: ORIGIN,
    signIn: { google, page: routes.signIn.href(), start: routes.google.start.href() },
  })
}

export { textOf }
