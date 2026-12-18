import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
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
import { createAdministratorStore } from './data/administrators.server.ts'
import { createSourceAnswerStore } from './data/source-answers.server.ts'
import { now } from './domain/time.ts'
import {
  checkConfiguration,
  type Environment,
  groupMembershipEndpoint,
  initialAdminEmail,
  isProduction,
  sourceEndpoints,
} from './environment.server.ts'
import { startRetention } from './jobs/retention.server.ts'
import { startSessionSweep } from './jobs/session-sweep.server.ts'
import { createAppRouter } from './router.ts'
import { createAskSource } from './sources/ask-source.server.ts'
import { CATALOGUE, type Catalogue } from './sources/catalogue.ts'
import { createWaitingFor, nothingWaiting } from './sources/waiting.server.ts'

/** The running app: what answers its requests and what stops it. */
export type Portal = {
  /** Stops the background jobs and closes the asset server and the database. A second call does nothing. */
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
 * `server.ts` is the host for working on Portál alone.
 *
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 * @param host.fetch The host's fetch, which answers a source in its process without leaving it
 *   (`architecture.md` § Sources); the global `fetch` without it.
 * @param host.checkMembership The suite's and the fake app's membership service; never in production.
 * @param host.fakeGoogle The suite's and the fake app's Google; never in production.
 * @param host.fetchSource How the suite and the fake app reach their fake sources; never in
 *   production.
 * @param host.sources The suite's and the fake app's catalogue of sources, in place of the real
 *   one; never in production.
 */
export async function createPortal(
  environment: Environment,
  host: {
    checkMembership?: MembershipCheck
    fakeGoogle?: FakeGoogle
    fetch?: typeof fetch
    fetchSource?: typeof fetch
    reportError?: ReportError
    sources?: Catalogue
  } = {},
): Promise<Portal> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }
  if (host.checkMembership !== undefined && isProduction(environment)) {
    throw new Error('Falešná služba členství nikdy neběží jako produkce.')
  }
  if ((host.fetchSource !== undefined || host.sources !== undefined) && isProduction(environment)) {
    throw new Error('Falešné zdroje nikdy neběží jako produkce.')
  }
  let endpoints = sourceEndpoints(environment, host.sources ?? CATALOGUE)

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)
    await seedAdministrator(database, environment)

    let endpoint = groupMembershipEndpoint(environment)
    let checkMembership =
      host.checkMembership ??
      (endpoint === null ? membershipUnavailable : createMembershipCheck(endpoint, { reportError }))

    let sources = endpoints.map((endpoint) => ({
      ask: createAskSource({ endpoint, fetch: host.fetchSource ?? host.fetch, now, reportError }),
      endpoint,
    }))
    let waitingFor =
      sources.length === 0
        ? nothingWaiting
        : createWaitingFor({
            now,
            reportError,
            sources,
            store: createSourceAnswerStore(database.database),
          })

    assets = await createAssets(environment)
    let router = createAppRouter({
      assets,
      checkMembership,
      database: database.database,
      environment,
      fakeGoogle: host.fakeGoogle,
      waitingFor,
    })
    let jobs = [
      startRetention(database.database, { reportError }),
      startSessionSweep(database.database, { reportError }),
    ]

    let openAssets = assets
    let closing: Promise<void> | null = null

    /* The jobs and the sources' questions first: either still writes into the database. */
    async function close(): Promise<void> {
      await Promise.allSettled([...jobs.map((job) => job.stop()), waitingFor.settle()])
      await Promise.allSettled([openAssets.close(), database.close()])
    }

    return {
      close() {
        closing ??= close()
        return closing
      },
      async fetch(request) {
        try {
          return await router.fetch(request)
        } catch (error) {
          // A request the browser gave up on rejects with its own abort reason, which is noise.
          if (!(request.signal.aborted && error === request.signal.reason)) {
            console.error(error)
            reportError(error, 'request')
          }
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}

/**
 * The first administrator, from `INITIAL_ADMIN_EMAIL` while the app has none. In production an app
 * with neither refuses to start: nobody could ever open Settings to name one.
 */
async function seedAdministrator(database: OpenDatabase, environment: Environment): Promise<void> {
  let administrators = createAdministratorStore(database.database)
  let email = initialAdminEmail(environment)
  if (email !== '') {
    await administrators.seedFirst(email, now())
    return
  }
  if (isProduction(environment) && (await administrators.list()).length === 0) {
    throw new Error('Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL.')
  }
}
