import type { JobWork as WorkOfJobs } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import type { AskSignerStanding } from '../auth/signer-standing.server.ts'
import type { InvoiceRepository } from '../data/invoice-repository.ts'
import type { SignatureStore } from '../data/signatures.server.ts'
import type { AccountingSheet } from '../google/accounting-sheet.server.ts'
import type { GasServices } from '../gas/services.server.ts'
import { runAccounting } from './accounting.server.ts'
import { runBounceSweep } from './bounces.server.ts'
import type { JobKey } from './jobs.ts'
import { sweepSessions } from './session-sweep.server.ts'
import { runStandingOrders } from './standing-orders.server.ts'

/** What each of Fakturace's jobs does in one run. */
export type JobWork = WorkOfJobs<JobKey>

export function createJobWork({
  accountingSheet,
  askSignerStanding,
  database,
  reportError,
  repository,
  services,
  signatures,
}: {
  /** `null` while the deployment names no sheet. */
  accountingSheet: AccountingSheet | null
  askSignerStanding: AskSignerStanding
  database: Database
  reportError: ReportError
  repository: InvoiceRepository
  services: GasServices
  signatures: SignatureStore
}): JobWork {
  return {
    accounting: (at) => runAccounting({ repository, sheet: accountingSheet }, at),
    bounces: (at) => runBounceSweep({ bounces: services.bounces, repository }, at),
    'session-sweep': async (at) => {
      await sweepSessions(database, at)
      return undefined
    },
    'standing-orders': (at) =>
      runStandingOrders(
        { askSignerStanding, pdf: services.pdf, reportError, repository, signatures },
        at,
      ),
  }
}
