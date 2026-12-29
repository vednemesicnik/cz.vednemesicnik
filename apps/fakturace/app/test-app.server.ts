import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Database } from 'remix/data-table'
import {
  createTestBrowser,
  type TestBrowser,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import type { Environment } from './environment.server.ts'
import { createFakturace, type Fakturace } from './fakturace.server.ts'
import { listFakeAccess } from './fake-access.server.ts'
import { FAKE_ACCOUNTS, FAKE_DOMAIN, FAKE_GROUPS } from './fake-people.ts'
import { createFakeGasServices } from './gas/fake-services.server.ts'
import { createFakeRegistry } from './registry/fake-registry.server.ts'
import { routes } from './routes.ts'

/*
 * The whole app as the suite drives it: on a database file of its own, the fake Google, the fake
 * membership and the fake services, with a browser that keeps cookies and follows no redirect.
 */

export const ORIGIN = 'http://127.0.0.1:44610'

export const ENVIRONMENT: Environment = {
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
  let database: Database | undefined

  function start(): Promise<Fakturace> {
    return createFakturace(
      { ...ENVIRONMENT, DATABASE_PATH: join(directory, 'fakturace.sqlite') },
      {
        checkMembership: membership.check,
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
    /** The app's own database, for what no form of it can write. */
    database: () => database!,
    google,
    membership,
    /** Starts the app again over the same database, with no answer about a group kept. */
    async restart() {
      await app.close()
      app = await start()
    },
    services,
  }
}
