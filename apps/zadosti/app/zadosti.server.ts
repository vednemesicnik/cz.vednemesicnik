import { createConnectedAccount } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import type { ConsentAnswers } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { type Assets, createAssets } from './assets.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { createScanFiles, type ScanFiles } from './data/scan-files.server.ts'
import { createAdministratorStore } from './data/administrators.server.ts'
import { APP_ACCOUNT_SCOPES } from './domain/app-account.ts'
import type { RequestKind } from './domain/request-kinds.ts'
import type { Roster } from './roster/roster.server.ts'
import { ACCOUNT_FIELD } from './domain/settings-fields.ts'
import { now } from './domain/time.ts'
import {
  adminEmail,
  appAccountEmail,
  appOrigin,
  checkConfiguration,
  type Environment,
  isProduction,
  tokenKey,
} from './environment.server.ts'
import type { PeriodicJob } from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { startRetention } from './jobs/retention.server.ts'
import { startScanSweep } from './jobs/scan-sweep.server.ts'
import { startSessionSweep } from './jobs/session-sweep.server.ts'
import { startUnverifiedSweep } from './jobs/unverified-sweep.server.ts'
import { errorWay } from './error-way.ts'
import { createAppRouter } from './router.ts'
import { routes } from './routes.ts'

/** The running app: what answers its requests and what stops it. */
export type Zadosti = {
  /**
   * Stops the background jobs and closes the asset server and the database. A second call does
   * nothing.
   */
  close(): Promise<void>
  /** Answers one request; an error the router let through is a logged 500. */
  fetch(request: Request): Promise<Response>
  /**
   * Has the app ask Google for an access token of its account, as filing an admission would, so an
   * account Google stopped accepting shows as _Odpojeno_; for the fake app and the suite.
   */
  refreshAccount(): Promise<void>
}

/**
 * Starts the app on the variables it is handed and resolves once it can answer.
 *
 * It owns no process: it listens on nothing, installs no signal handler and never exits. A
 * misconfiguration rejects with its Czech message and leaves nothing open, so a host serving other
 * sites beside it can answer this one's hostname with an error and keep serving the rest.
 * `server.ts` is the host for working on Žádosti alone.
 *
 * @param host.fakeConsent Google's consent for the app's account, and its token endpoint, Drive and
 *   Sheets behind one `fetch`, for the suite and the fake app; a host never passes it.
 * @param host.fakeGoogle Google's answers for the suite and the fake app; a host never passes it.
 * @param host.kinds The kinds of request in place of the deployment's (`requestKinds`), so the suite can prove one
 *   kind's group sees nothing of another's; a host never passes it.
 * @param host.mailer The mail service for the suite and the fake app; a host never passes it, and
 *   the app calls `zadosti@`'s (`GAS_MAIL_SEND_URL`) or, outside production without it, none.
 * @param host.membership The membership script for the suite and the fake app; a host never
 *   passes it, and the app asks the deployed one (`GAS_GROUP_MEMBERSHIP_URL`) or, without it,
 *   none.
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 * @param host.roster The newsroom's roster for the suite and the fake app; a host never passes it,
 *   and the app asks Publikace (`ROSTER_SOURCE_URL`).
 * @param host.scanFiles The folder of signed declarations for the suite and the fake app; a host
 *   never passes it, and the app keeps them beside its database.
 */
export async function createZadosti(
  environment: Environment,
  host: {
    fakeConsent?: ConsentAnswers
    fakeGoogle?: FakeGoogle
    kinds?: readonly RequestKind[]
    mailer?: Mailer
    membership?: MembershipCheck
    reportError?: ReportError
    roster?: Roster
    scanFiles?: ScanFiles
  } = {},
): Promise<Zadosti> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }
  if (host.fakeConsent !== undefined && isProduction(environment)) {
    throw new Error('Falešný souhlas Googlu nikdy neběží jako produkce.')
  }
  if (host.mailer !== undefined && isProduction(environment)) {
    throw new Error('Falešná pošta nikdy neběží jako produkce.')
  }
  if (host.membership !== undefined && isProduction(environment)) {
    throw new Error('Falešné členství ve skupinách nikdy neběží jako produkce.')
  }
  if (host.kinds !== undefined && isProduction(environment)) {
    throw new Error('Jiné druhy žádostí než ty v kódu nikdy neběží jako produkce.')
  }
  if (host.roster !== undefined && isProduction(environment)) {
    throw new Error('Falešná soupiska nikdy neběží jako produkce.')
  }
  if (host.scanFiles !== undefined && isProduction(environment)) {
    throw new Error('Falešné úložiště prohlášení nikdy neběží jako produkce.')
  }

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let scanFiles = host.scanFiles ?? createScanFiles(databasePath(environment))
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
     * address listed is replaced and its sessions deleted, the same one changes nothing. Production has
     * already refused to start without it.
     */
    await createAdministratorStore(database.database).reconcile(adminEmail(environment), now())

    let connectedAccount = createConnectedAccount(database.database, environment, {
      callbackPath: routes.admin.settings.account.callback.href(),
      changeField: ACCOUNT_FIELD,
      expectedEmail: appAccountEmail(environment),
      fakeConsent: host.fakeConsent,
      key: tokenKey(environment),
      now,
      origin: appOrigin(environment),
      reportError,
      scopes: APP_ACCOUNT_SCOPES,
    })

    assets = await createAssets(environment)
    let router = createAppRouter({
      assets,
      connectedAccount,
      database: database.database,
      environment,
      fakeGoogle: host.fakeGoogle,
      kinds: host.kinds,
      mailer: host.mailer,
      membership: host.membership,
      reportError,
      roster: host.roster,
      scanFiles,
    })
    jobs = [
      startRetention(database.database, { reportError }),
      startScanSweep(database.database, { reportError, scanFiles }),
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
          .then(() => scanFiles.close())
        return closing
      },
      fetch: answerWithErrorPages({
        answer: (request) => router.fetch(request),
        appName: 'Žádosti',
        assets,
        reportError,
        wayOn: errorWay,
      }),
      async refreshAccount() {
        await connectedAccount.token.token()
      },
    }
  } catch (error) {
    await Promise.all(jobs.map((job) => job.stop()))
    await Promise.allSettled([assets?.close(), database.close()])
    scanFiles.close()
    throw error
  }
}
