import { createAction } from 'remix/router'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { ScanFiles } from '../../../data/scan-files.server.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import type { RequestAccess } from '../requests/request-access.tsx'
import {
  allowedApplication,
  ALREADY_ENDED_TOAST,
  decidedApplication,
} from './allowed-application.ts'
import { backToQueue } from './back-to-queue.ts'
import type { MembershipPages } from './pages.tsx'

const CLOSED_TOAST: PageToast = { message: tied`Přihláška je smazaná.`, tone: 'neutral' }

/** The dialog _Uzavřít bez přijetí_ (`23i`), over the application at its own address. */
export function createAskCloseAction(access: RequestAccess, pages: MembershipPages) {
  return createAction(routes.admin.memberships.askClose, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await allowedApplication(access, context, context.params.id)
      if (found instanceof Response) return found
      return pages.request(context, found.id, { dialog: 'close' })
    },
  })
}

/** Deletes the application with its declaration. The applicant gets no message. */
export function createCloseAction({
  access,
  memberships,
  reportError,
  scanFiles,
}: {
  access: RequestAccess
  memberships: Pick<MembershipStore, 'close' | 'findScan'>
  reportError: ReportError
  scanFiles: Pick<ScanFiles, 'remove'>
}) {
  return createAction(routes.admin.memberships.close, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await decidedApplication(access, context)
      if (found instanceof Response) return found
      let scan = await memberships.findScan(found.id)
      let isClosed = await memberships.close(found.id)
      if (!isClosed) return backToQueue(context, ALREADY_ENDED_TOAST)
      try {
        if (scan !== null) await scanFiles.remove(scan.id)
      } catch (error) {
        /* No page reaches the file any more, and the hourly sweep tries again. */
        reportError(error, 'data')
      }
      return backToQueue(context, CLOSED_TOAST)
    },
  })
}
