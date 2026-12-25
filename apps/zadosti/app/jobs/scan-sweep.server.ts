import type { Database } from 'remix/data-table'
import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { createMembershipStore } from '../data/memberships.server.ts'
import type { ScanFiles } from '../data/scan-files.server.ts'
import { now } from '../domain/time.ts'

export const SCAN_SWEEP_INTERVAL_MS = 60 * 60 * 1000

/**
 * Deletes the files of signed declarations no application has: one whose application was deleted,
 * and one left by a process that ended between the file and its row. Answers how many went.
 */
export async function sweepScans(
  database: Database,
  scanFiles: Pick<ScanFiles, 'sweep'>,
  at: Temporal.Instant = now(),
): Promise<number> {
  return scanFiles.sweep(await createMembershipStore(database).scanIds(), at)
}

/** The hourly deletion (architecture § Background work): once at the start and then every hour. */
export function startScanSweep(
  database: Database,
  { reportError, scanFiles }: { reportError: ReportError; scanFiles: ScanFiles },
): PeriodicJob {
  return startPeriodicJob(() => sweepScans(database, scanFiles), {
    failure: 'Signed declarations without an application were not deleted',
    intervalMs: SCAN_SWEEP_INTERVAL_MS,
    reportError,
  })
}
