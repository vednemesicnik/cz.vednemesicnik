import { type Assets, createAssets } from './assets.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { FakeGoogle } from './auth/fake-google.server.ts'
import { createAdministratorStore } from './data/administrators.server.ts'
import { now } from './domain/time.ts'
import {
  checkConfiguration,
  type Environment,
  initialAdminEmail,
  isProduction,
} from './environment.server.ts'
import { type SessionSweep, startSessionSweep } from './jobs/session-sweep.server.ts'
import { createAppRouter } from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Ucty = {
  /**
   * Stops the nightly job and closes the asset server and the database. A second call does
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
 * `server.ts` is the host for working on Účty alone.
 *
 * @param host.fakeGoogle Google's answers for the suite and the fake app; a host never passes it.
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 */
export async function createUcty(
  environment: Environment,
  host: { fakeGoogle?: FakeGoogle; reportError?: ReportError } = {},
): Promise<Ucty> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null
  let sweep: SessionSweep | null = null

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)

    /* The first administrator, only while nobody is listed (`20f`). Production refuses to run
       with nobody listed, since then nobody could ever sign in. */
    let administrators = createAdministratorStore(database.database)
    await administrators.seedInitial(initialAdminEmail(environment), now())
    if (isProduction(environment) && (await administrators.list()).length === 0) {
      throw new Error('Účty nemají žádného správce a chybí INITIAL_ADMIN_EMAIL.')
    }

    assets = await createAssets(environment)
    let router = createAppRouter({
      assets,
      database: database.database,
      environment,
      fakeGoogle: host.fakeGoogle,
    })
    sweep = startSessionSweep(database.database, { reportError })

    let openAssets = assets
    let openSweep = sweep
    let closing: Promise<void> | null = null

    return {
      close() {
        closing ??= openSweep
          .stop()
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
    await sweep?.stop()
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}
