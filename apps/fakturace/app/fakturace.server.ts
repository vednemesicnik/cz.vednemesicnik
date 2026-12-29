import { settleBeforeClosing } from '@vednemesicnik/server-kit/closing.server.ts'
import type { PeriodicJob } from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { releaseGate } from '@vednemesicnik/server-kit/release-gate.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { sweepExpiredSessions } from '@vednemesicnik/server-kit/sign-in/session-sweep.server.ts'
import type { Database } from 'remix/data-table'

import { startAccountingExporter } from './accounting.server.ts'
import { type Assets, createAssets } from './assets.ts'
import { startBackupScheduler } from './backups.server.ts'
import { startBounceSweeper } from './bounces.server.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { createSeedState } from './data/fixtures.server.ts'
import { createInvoiceRepository } from './data/invoice-repository.server.ts'
import type { InvoiceRepository } from './data/invoice-repository.ts'
import { prepareDatabase } from './data/seed.server.ts'
import { createSignatureStore, type SignatureStore } from './data/signatures.server.ts'
import {
  checkConfiguration,
  type Environment,
  groupMembershipEndpoint,
  isProduction,
  isUnreleased,
} from './environment.server.ts'
import { createGasServices, type GasServices } from './gas/services.server.ts'
import { createAresRegistry } from './registry/ares.server.ts'
import type { Registry } from './registry/registry.server.ts'
import { createAppRouter } from './router.ts'
import { startRecurrenceScheduler } from './scheduler.server.ts'

/** The running app: what answers its requests and what stops it. */
export type Fakturace = {
  /** Stops the background work and closes the asset server and the database. A second call does nothing. */
  close(): Promise<void>
  /** Answers one request; an error the router let through is a logged 500. */
  fetch(request: Request): Promise<Response>
}

/** What only the suite and the fake app hand over, and what no production start takes. */
export type FakturaceFakes = {
  checkMembership?: MembershipCheck
  fakeGoogle?: FakeGoogle
  fakeRegistry?: Registry
  fakeServices?: GasServices
  /** Handed the migrated database, for what no form of the app can write. */
  lendDatabase?: (database: Database) => void
}

const FAKES_REFUSED: Record<keyof FakturaceFakes, string> = {
  checkMembership: 'Falešná služba členství nikdy neběží jako produkce.',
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

/**
 * Everything the app does with nobody at a screen: standing orders, returned e-mails, the backup
 * and the accountant's sheet.
 *
 * Behind the release gate as every path is: the app is on the server before the association
 * invoices from it, and a standing order must not issue here what the old script still issues.
 */
function startBackgroundWork(
  environment: Environment,
  work: {
    database: Database
    reportError: ReportError
    repository: InvoiceRepository
    services: GasServices
    signatures: SignatureStore
  },
): PeriodicJob[] {
  if (!isUnreleased(environment)) return []

  let { database, reportError, repository, services, signatures } = work
  return [
    startRecurrenceScheduler({ pdf: services.pdf, reportError, repository, signatures }),
    startBounceSweeper({ bounces: services.bounces, reportError, repository }),
    startBackupScheduler({ backup: services.backup, database, reportError }),
    startAccountingExporter({ exporter: services.accounting, reportError, repository }),
  ]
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
    await sweepExpiredSessions(database, Temporal.Now.instant())
    host.lendDatabase?.(database)

    let endpoint = groupMembershipEndpoint(environment)
    let services = host.fakeServices ?? createGasServices(environment)
    let repository = createInvoiceRepository(database)
    let signatures = createSignatureStore(database)

    assets = await createAssets(environment)
    let router = createAppRouter({
      assets,
      checkMembership:
        host.checkMembership ??
        (endpoint === null
          ? membershipUnavailable
          : createMembershipCheck(endpoint, { reportError })),
      database,
      environment,
      fakeGoogle: host.fakeGoogle,
      registry: host.fakeRegistry ?? createAresRegistry(),
      repository,
      services,
      signatures,
    })
    let work = startBackgroundWork(environment, {
      database,
      reportError,
      repository,
      services,
      signatures,
    })

    let openAssets = assets
    let closing: Promise<void> | null = null

    /* The background work first: a run in progress still writes into the database. */
    async function close(): Promise<void> {
      await settleBeforeClosing(work.map((job) => job.stop()))
      await Promise.allSettled([openAssets.close(), opened.close()])
    }

    async function answer(request: Request): Promise<Response> {
      try {
        return await router.fetch(request)
      } catch (error) {
        // A request the browser gave up on is no error.
        if (!(request.signal.aborted && error === request.signal.reason)) {
          console.error(error)
          reportError(error, 'request')
        }
        return new Response('Internal Server Error', { status: 500 })
      }
    }

    return {
      close() {
        closing ??= close()
        return closing
      },
      fetch: releaseGate(environment, answer),
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), opened.close()])
    throw error
  }
}
