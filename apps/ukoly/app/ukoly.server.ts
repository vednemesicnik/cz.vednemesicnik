import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import { type Assets, createAssets } from './assets.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { checkConfiguration, type Environment } from './environment.server.ts'
import { errorWay } from './error-way.ts'
import { releaseGate } from './release-gate.server.ts'
import { createAppRouter } from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Ukoly = {
  /** Closes the asset server and the database. A second call does nothing. */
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
 */
export async function createUkoly(
  environment: Environment,
  host: { reportError?: ReportError } = {},
): Promise<Ukoly> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)

    assets = await createAssets(environment)
    let router = createAppRouter({ assets })

    let openAssets = assets
    let closing: Promise<void> | null = null

    async function close(): Promise<void> {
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
