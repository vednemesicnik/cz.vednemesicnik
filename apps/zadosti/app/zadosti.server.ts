import { type Assets, createAssets } from './assets.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createAdministratorStore } from './data/administrators.server.ts'
import { now } from './domain/time.ts'
import {
  adminEmail,
  checkConfiguration,
  type Environment,
  isProduction,
} from './environment.server.ts'
import type { PeriodicJob } from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { startRetention } from './jobs/retention.server.ts'
import { startSessionSweep } from './jobs/session-sweep.server.ts'
import { startUnverifiedSweep } from './jobs/unverified-sweep.server.ts'
import { createAppRouter } from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Zadosti = {
  /**
   * Stops the background jobs and closes the asset server and the database. A second call does
   * nothing.
   */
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
 * `server.ts` is the host for working on Žádosti alone.
 *
 * @param host.fakeGoogle Google's answers for the suite and the fake app; a host never passes it.
 * @param host.mailer The mail service for the suite and the fake app; a host never passes it, and
 *   the app calls `zadosti@`'s (`GAS_MAIL_SEND_URL`) or, outside production without it, none.
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 */
export async function createZadosti(
  environment: Environment,
  host: { fakeGoogle?: FakeGoogle; mailer?: Mailer; reportError?: ReportError } = {},
): Promise<Zadosti> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }
  if (host.mailer !== undefined && isProduction(environment)) {
    throw new Error('Falešná pošta nikdy neběží jako produkce.')
  }

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null
  let jobs: PeriodicJob[] = []

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)

    /*
     * `ADMIN_EMAIL` decides who is listed, at every start (`20f`): nobody listed adds it, another
     * address listed is replaced and signed out, the same one changes nothing. Production has
     * already refused to start without it.
     */
    await createAdministratorStore(database.database).reconcile(adminEmail(environment), now())

    assets = await createAssets(environment)
    let router = createAppRouter({
      assets,
      database: database.database,
      environment,
      fakeGoogle: host.fakeGoogle,
      mailer: host.mailer,
    })
    jobs = [
      startRetention(database.database, { reportError }),
      startSessionSweep(database.database, { reportError }),
      startUnverifiedSweep(database.database, { reportError }),
    ]

    let openAssets = assets
    let openJobs = jobs
    let closing: Promise<void> | null = null

    return {
      close() {
        closing ??= Promise.all(openJobs.map((job) => job.stop()))
          .then(() => Promise.allSettled([openAssets.close(), database.close()]))
          .then(() => {})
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
    await Promise.all(jobs.map((job) => job.stop()))
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}
