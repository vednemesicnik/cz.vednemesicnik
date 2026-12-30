import { createConnectedAccount } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import type { ConsentAnswers } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { settleBeforeClosing } from '@vednemesicnik/server-kit/closing.server.ts'
import { createGoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { spreadsheetUrl } from '@vednemesicnik/server-kit/google/spreadsheet-url.ts'
import { failingWork } from '@vednemesicnik/server-kit/jobs/failing-work.ts'
import {
  createJobRunner,
  type JobRunner,
} from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { createJobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { releaseGate } from '@vednemesicnik/server-kit/release-gate.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import {
  createAdministratorStore,
  seedInitialAdministrator,
} from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
  rememberGroupNames,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import type { Database } from 'remix/data-table'

import { type Assets, createAssets } from './assets.ts'
import { createSignerStanding } from './auth/signer-standing.server.ts'
import { createAccessGroupStore } from './data/access-groups.server.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { createSeedState } from './data/fixtures.server.ts'
import { createInvoiceRepository } from './data/invoice-repository.server.ts'
import { prepareDatabase } from './data/seed.server.ts'
import { createSignatureStore } from './data/signatures.server.ts'
import { APP_ACCOUNT_SCOPES } from './domain/app-account.ts'
import { ACCOUNT_FIELD } from './domain/settings-fields.ts'
import {
  accountingSpreadsheetId,
  appAccountEmail,
  appOrigin,
  checkConfiguration,
  type Environment,
  groupMembershipEndpoint,
  isProduction,
  isUnreleased,
  tokenKey,
} from './environment.server.ts'
import { errorWay } from './error-way.ts'
import { createGasServices, type GasServices } from './gas/services.server.ts'
import { createAccountingSheet } from './google/accounting-sheet.server.ts'
import { createJobWork } from './jobs/job-work.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import { createAresRegistry } from './registry/ares.server.ts'
import type { Registry } from './registry/registry.server.ts'
import { createAppRouter } from './router.ts'
import { routes } from './routes.ts'

/** The running app: what answers its requests and what stops it. */
export type Fakturace = {
  /** Stops the background work and closes the asset server and the database. A second call does nothing. */
  close(): Promise<void>
  /** Answers one request; an error the router let through is a logged 500. */
  fetch(request: Request): Promise<Response>
  /** Asks Google whether it still takes the app's account, for the suite and the fake app. */
  refreshAccount(): Promise<void>
  /** Runs one background job now as its schedule would, for the controls of the fake app. */
  runJob(job: JobKey, workAt?: Temporal.Instant): Promise<void>
}

/** What only the suite and the fake app hand over, and what no production start takes. */
export type FakturaceFakes = {
  checkMembership?: MembershipCheck
  /** Which background jobs fail instead of doing their work. */
  failsJob?: (job: JobKey) => boolean
  /** Google's consent, with the token endpoint and the APIs behind it. */
  fakeConsent?: ConsentAnswers
  fakeGoogle?: FakeGoogle
  fakeRegistry?: Registry
  fakeServices?: GasServices
  /** Handed the migrated database, for what no form of the app can write. */
  lendDatabase?: (database: Database) => void
}

const FAKES_REFUSED: Record<keyof FakturaceFakes, string> = {
  checkMembership: 'Falešná služba členství nikdy neběží jako produkce.',
  failsJob: 'Úlohy na pozadí v produkci neselhávají na povel.',
  fakeConsent: 'Falešný souhlas Googlu nikdy neběží jako produkce.',
  fakeGoogle: 'Falešné přihlášení Googlem nikdy neběží jako produkce.',
  fakeRegistry: 'Falešný registr nikdy neběží jako produkce.',
  fakeServices: 'Falešné služby Googlu nikdy neběží jako produkce.',
  lendDatabase: 'Databáze se v produkci nikomu nepůjčuje.',
}

function refuseFakesInProduction(environment: Environment, host: FakturaceFakes): void {
  if (!isProduction(environment)) return
  for (let name of Object.keys(FAKES_REFUSED) as (keyof FakturaceFakes)[]) {
    if (host[name] !== undefined) throw new Error(FAKES_REFUSED[name])
  }
}

/** The membership service, or outside production without one a check that never knows. */
function membershipCheck(environment: Environment, reportError: ReportError): MembershipCheck {
  let endpoint = groupMembershipEndpoint(environment)
  return endpoint === null
    ? membershipUnavailable
    : createMembershipCheck(endpoint, { reportError })
}

/** How often the clock is looked at for a job whose time came. */
const JOBS_TICK_MS = 60_000

/**
 * Starts what the app does with nobody at a screen, the background jobs at their times; `null` when
 * it starts none.
 *
 * Behind the release gate as every path is: the app is on the server before the association
 * invoices from it, and a standing order must not issue here what the old script still issues.
 */
function startBackgroundWork(
  environment: Environment,
  jobRunner: JobRunner<JobKey>,
  reportError: ReportError,
): PeriodicJob | null {
  if (!isUnreleased(environment)) return null

  return startPeriodicJob(jobRunner.runDue, {
    failure: 'The background jobs were not looked at',
    intervalMs: JOBS_TICK_MS,
    reportError,
  })
}

/**
 * Starts the app on the variables it is handed and resolves once it can answer.
 *
 * It owns no process: it listens on nothing, installs no signal handler and never exits. A
 * misconfiguration rejects with its Czech message and leaves nothing open, so a host serving other
 * sites beside it can answer this one's hostname with an error and keep serving the rest.
 * `server.ts` is the host for working on Fakturace alone.
 *
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 */
export async function createFakturace(
  environment: Environment,
  host: FakturaceFakes & { reportError?: ReportError } = {},
): Promise<Fakturace> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  refuseFakesInProduction(environment, host)

  let opened: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null

  try {
    let { database } = opened
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database)
    /* Made-up invoices go into an empty database only outside production: in the association's
       books nobody could tell them from the real ones. */
    await prepareDatabase(database, isProduction(environment) ? null : createSeedState())
    await seedInitialAdministrator(database, environment, Temporal.Now.instant())
    host.lendDatabase?.(database)

    let accessGroups = createAccessGroupStore(database)
    let checkMembership = rememberGroupNames(
      host.checkMembership ?? membershipCheck(environment, reportError),
      (group, name) => accessGroups.recordName(group, name),
      reportError,
    )
    let groupAnswers = createGroupAnswers(checkMembership, () => Temporal.Now.instant())
    let askSignerStanding = createSignerStanding(groupAnswers, accessGroups)
    let services = host.fakeServices ?? createGasServices(environment)
    let repository = createInvoiceRepository(database)
    let signatures = createSignatureStore(database)
    let connectedAccount = createConnectedAccount(database, environment, {
      callbackPath: routes.settings.account.callback.href(),
      changeField: ACCOUNT_FIELD,
      expectedEmail: appAccountEmail(environment),
      fakeConsent: host.fakeConsent,
      key: tokenKey(environment),
      now: () => Temporal.Now.instant(),
      origin: appOrigin(environment),
      reportError,
      scopes: APP_ACCOUNT_SCOPES,
    })
    let spreadsheetId = accountingSpreadsheetId(environment)
    let accountingSheet =
      spreadsheetId === null
        ? null
        : createAccountingSheet({
            call: createGoogleAsk({
              account: connectedAccount.token,
              area: 'accounting',
              reportError,
            }),
            spreadsheetId,
          })
    let jobRuns = createJobRunStore(database, { newId: newRowId })
    let jobRunner = createJobRunner({
      jobs: JOBS,
      now: () => Temporal.Now.instant(),
      reportError,
      runs: jobRuns,
      work: failingWork(
        createJobWork({
          accountingSheet,
          askSignerStanding,
          database,
          reportError,
          repository,
          services,
          signatures,
        }),
        host.failsJob,
      ),
    })

    assets = await createAssets(environment)
    let router = createAppRouter({
      accessGroups,
      account: connectedAccount.account,
      accountConsent: connectedAccount.consent,
      administrators: createAdministratorStore(database, { changeField: 'administrator' }),
      askSignerStanding,
      assets,
      checkMembership,
      database,
      environment,
      fakeGoogle: host.fakeGoogle,
      groupAnswers,
      jobRunner,
      jobRuns,
      registry: host.fakeRegistry ?? createAresRegistry(),
      repository,
      services,
      sheetHref: spreadsheetId === null ? null : spreadsheetUrl(spreadsheetId),
      signatures,
    })
    let backgroundWork = startBackgroundWork(environment, jobRunner, reportError)

    let openAssets = assets
    let closing: Promise<void> | null = null

    /* The background work first: a run in progress still writes into the database, and so does the
       name of a group the membership service is still being asked about. */
    async function close(): Promise<void> {
      await settleBeforeClosing([
        backgroundWork?.stop() ?? Promise.resolve(),
        jobRunner.stop(),
        groupAnswers.idle(),
      ])
      await Promise.allSettled([openAssets.close(), opened.close()])
    }

    let answer = (request: Request): Promise<Response> => {
      let answerPage = answerWithErrorPages({
        answer: (asked) => router.fetch(asked),
        appName: 'Fakturace',
        assets: openAssets,
        reportError,
        wayOn: (failure) => errorWay(failure, request),
      })
      return answerPage(request)
    }

    return {
      close() {
        closing ??= close()
        return closing
      },
      fetch: releaseGate(environment, answer),
      async refreshAccount() {
        await connectedAccount.token.token()
      },
      runJob: jobRunner.runScheduled,
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), opened.close()])
    throw error
  }
}
