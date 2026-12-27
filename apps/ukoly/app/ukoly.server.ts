import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import type { Database } from 'remix/data-table'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { seedInitialAdministrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import { type Assets, createAssets } from './assets.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { now } from './domain/time.ts'
import {
  checkConfiguration,
  type Environment,
  groupMembershipEndpoint,
  isProduction,
} from './environment.server.ts'
import { errorWay } from './error-way.ts'
import { startRetention } from './jobs/retention.server.ts'
import { releaseGate } from './release-gate.server.ts'
import { createAppRouter } from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Ukoly = {
  /** Stops the retention and closes the asset server and the database. A second call does nothing. */
  close(): Promise<void>
  /** Answers one request; an error the router let through is a logged 500. */
  fetch(request: Request): Promise<Response>
}

/**
 * Starts the app on the variables it is handed and resolves once it can answer.
 *
 * It owns no process: it listens on nothing, installs no signal handler and never exits. A
 * misconfiguration rejects with its Czech message and leaves nothing open, so a host serving other
 * sites beside it can answer this one's hostname with an error and keep serving the rest.
 * `server.ts` is the host for working on Úkoly alone.
 *
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 * @param host.checkMembership The suite's and the fake app's membership service; never in production.
 * @param host.fakeGoogle The suite's and the fake app's Google; never in production.
 * @param host.lendDatabase Hands the migrated database to the suite and the fake app, for what no
 *   form of the app can write; never in production.
 */
export async function createUkoly(
  environment: Environment,
  host: {
    checkMembership?: MembershipCheck
    fakeGoogle?: FakeGoogle
    lendDatabase?: (database: Database) => void
    reportError?: ReportError
  } = {},
): Promise<Ukoly> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }
  if (host.checkMembership !== undefined && isProduction(environment)) {
    throw new Error('Falešná služba členství nikdy neběží jako produkce.')
  }
  if (host.lendDatabase !== undefined && isProduction(environment)) {
    throw new Error('Databáze se v produkci nikomu nepůjčuje.')
  }

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)
    await seedInitialAdministrator(database.database, environment, now())
    host.lendDatabase?.(database.database)

    let endpoint = groupMembershipEndpoint(environment)
    let checkMembership =
      host.checkMembership ??
      (endpoint === null ? membershipUnavailable : createMembershipCheck(endpoint, { reportError }))

    assets = await createAssets(environment)
    let router = createAppRouter({
      assets,
      checkMembership,
      database: database.database,
      environment,
      fakeGoogle: host.fakeGoogle,
    })
    let retention = startRetention(database.database, { reportError })

    let openAssets = assets
    let closing: Promise<void> | null = null

    /* The retention first: a run in progress still writes into the database. */
    async function close(): Promise<void> {
      await retention.stop()
      await Promise.allSettled([openAssets.close(), database.close()])
    }

    return {
      close() {
        closing ??= close()
        return closing
      },
      fetch: releaseGate(
        environment,
        answerWithErrorPages({
          answer: (request) => router.fetch(request),
          appName: 'Úkoly',
          assets,
          reportError,
          wayOn: errorWay,
        }),
      ),
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}
