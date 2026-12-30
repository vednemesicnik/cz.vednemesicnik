import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Database } from 'remix/data-table'
import { withFakeApis } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import {
  createTestBrowser,
  type TestBrowser,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import type { Environment } from './environment.server.ts'
import { createFakturace, type Fakturace } from './fakturace.server.ts'
import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { listFakeAccess } from './fake-access.server.ts'
import { FAKE_ACCOUNTS, FAKE_DOMAIN, FAKE_GROUPS } from './fake-people.ts'
import { createFakeGasServices } from './gas/fake-services.server.ts'
import { createFakeAccountingSheet } from './google/fake-accounting-sheet.server.ts'
import type { JobKey } from './jobs/jobs.ts'
import { createFakeRegistry } from './registry/fake-registry.server.ts'
import { routes } from './routes.ts'

/*
 * The whole app as the suite drives it: on a database file of its own, the fake Google, the fake
 * membership and the fake services, with a browser that keeps cookies and follows no redirect.
 */

export const ORIGIN = 'http://127.0.0.1:44610'

/** The only account a connection accepts. */
export const APP_ACCOUNT = `fakturace.app@${FAKE_DOMAIN}`

export const ENVIRONMENT: Environment = {
  ACCOUNTING_SPREADSHEET_ID: 'fake-accounting-sheet',
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: FAKE_DOMAIN,
  INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.editor.email,
  NODE_ENV: 'test',
}

/**
 * Starts the app on a temporary database; `close()` removes it.
 *
 * @param options.isNew A deployment nobody has opened yet: its first administrator and no group.
 */
export async function startTestApp({ isNew = false }: { isNew?: boolean } = {}) {
  let directory = await mkdtemp(join(tmpdir(), 'fakturace-'))
  let google = createFakeGoogle(FAKE_ACCOUNTS.editor)
  let membership = createFakeMembership(FAKE_GROUPS)
  let services = createFakeGasServices()
  let consent = createFakeAccountConsent(APP_ACCOUNT)
  let sheet = createFakeAccountingSheet()
  let failingJobs = new Set<JobKey>()
  let database: Database | undefined

  function start(): Promise<Fakturace> {
    return createFakturace(
      { ...ENVIRONMENT, DATABASE_PATH: join(directory, 'fakturace.sqlite') },
      {
        checkMembership: membership.check,
        failsJob: (job) => failingJobs.has(job),
        fakeConsent: withFakeApis(consent, { 'sheets.googleapis.com': sheet.fetch }),
        fakeGoogle: google,
        fakeRegistry: createFakeRegistry(),
        fakeServices: services,
        lendDatabase: (lent) => {
          database = lent
        },
      },
    )
  }
  let app = await start()
  if (!isNew) await listFakeAccess(database!)

  return {
    /** A browser with a cookie jar, following no redirect, that signs in through the fake Google. */
    browser: (): TestBrowser =>
      createTestBrowser({
        fetch: (request) => app.fetch(request),
        origin: ORIGIN,
        signIn: {
          google,
          page: routes.auth.signIn.href(),
          start: routes.auth.google.start.href(),
        },
      }),
    async close() {
      await app.close()
      await rm(directory, { force: true, recursive: true })
    },
    /** Google's answer to _Připojit účet_, and the account no longer accepted. */
    consent,
    /** The app's own database, for what no form of it can write. */
    database: () => database!,
    /** The jobs that fail while they are in here. */
    failingJobs,
    google,
    membership,
    refreshAccount: () => app.refreshAccount(),
    /** Starts the app again over the same database, with no answer about a group kept. */
    async restart() {
      await app.close()
      app = await start()
    },
    runJob: (job: JobKey) => app.runJob(job),
    services,
    /** The accountant's sheet as Google keeps it. */
    sheet,
  }
}
