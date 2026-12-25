import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { AdmissionStore } from '../data/admissions.server.ts'
import type { MembershipStore } from '../data/memberships.server.ts'
import type { ScanFiles } from '../data/scan-files.server.ts'

/** Deletes an application whose admission stands in the members' sheet, with its declaration. */
export type EndAdmission = (requestId: string) => Promise<void>

export function createEndAdmission({
  admissions,
  memberships,
  removeScan,
}: {
  admissions: Pick<AdmissionStore, 'end'>
  memberships: Pick<MembershipStore, 'findScan'>
  removeScan: RemoveScan
}): EndAdmission {
  return async (requestId) => {
    let scan = await memberships.findScan(requestId)
    if (await admissions.end(requestId)) await removeScan(scan?.id ?? null)
  }
}

/** Removes the declaration's file of an application that is deleted; it never throws. */
export type RemoveScan = (scanId: string | null) => Promise<void>

export function createRemoveScan({
  reportError,
  scanFiles,
}: {
  reportError: ReportError
  scanFiles: Pick<ScanFiles, 'remove'>
}): RemoveScan {
  return async (scanId) => {
    try {
      if (scanId !== null) await scanFiles.remove(scanId)
    } catch (error) {
      /* No page reaches the file any more, and the hourly sweep tries again. */
      reportError(error, 'data')
    }
  }
}
