import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Database } from 'remix/data-table'
import {
  createTestBrowser,
  type TestBrowser,
  textOf,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import type { Environment } from './environment.server.ts'
import { FAKE_ACCOUNTS, FAKE_DOMAIN, FAKE_GROUPS } from './fake-people.ts'
import { routes } from './routes.ts'
import { createUkoly, type Ukoly } from './ukoly.server.ts'

/*
 * The app as the suite drives it: on a database file of its own, the fake Google and the fake
 * membership script, with a browser that keeps cookies and follows no redirect.
 */

export const ORIGIN = 'http://127.0.0.1:44510'

/** The first administrator, in every group but `sefredaktorstvo@` and `grafika@`. */
export const MARIE: FakeAccount = FAKE_ACCOUNTS.administrator
/** In `vsichni@`, `redakce@` and `web@`. */
export const JANA: FakeAccount = FAKE_ACCOUNTS.member
/** In `vsichni@` and `sefredaktorstvo@`. */
export const TOMAS: FakeAccount = FAKE_ACCOUNTS.editor
/** On the domain, in no group. */
export const EVA: FakeAccount = FAKE_ACCOUNTS.outsider
/** Not on the domain. */
export const PETR: FakeAccount = FAKE_ACCOUNTS.personal

export const ENVIRONMENT: Environment = {
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: FAKE_DOMAIN,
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
  let directory = await mkdtemp(join(tmpdir(), `ukoly-${prefix}-`))
  let databaseFile = join(directory, 'ukoly.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership(FAKE_GROUPS)
  let database: Database | undefined
  let app: Ukoly = await createUkoly(
    { ...ENVIRONMENT, ...environment, DATABASE_PATH: databaseFile },
    {
      checkMembership: membership.check,
      fakeGoogle: google,
      lendDatabase: (lent) => {
        database = lent
      },
    },
  )

  return {
    app,
    /** A browser with a cookie jar, following no redirect, that signs in through the fake Google. */
    browser: (): TestBrowser =>
      createTestBrowser({
        fetch: (request) => app.fetch(request),
        origin: ORIGIN,
        signIn: { google, page: routes.signIn.href(), start: routes.google.start.href() },
      }),
    async close() {
      await app.close()
      await rm(directory, { force: true, recursive: true })
    },
    /** The app's own database, for what no form of it can write. */
    database: database!,
    databaseFile,
    google,
    membership,
  }
}

/** Adds a board through its dialog, as an administrator signed in in `browser`. */
export async function addBoard(
  browser: TestBrowser,
  fields: { group: string; key: string; name: string },
): Promise<Response> {
  let token = await browser.csrfToken(routes.settings.boards.add.href())
  return browser.post(routes.settings.boards.create.href(), {
    _csrf: token,
    ...fields,
    group: fields.group.includes('@') ? fields.group : `${fields.group}@${FAKE_DOMAIN}`,
  })
}

export { textOf }
