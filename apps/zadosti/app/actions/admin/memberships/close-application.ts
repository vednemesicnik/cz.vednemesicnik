import { createAction } from 'remix/router'
import { flashToast, type PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { MembershipAdmissions } from '../../../membership/membership-admissions.server.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import type { RequestAccess } from '../requests/request-access.tsx'
import { CLOSE_WAITS_TOAST } from './admission-words.ts'
import {
  allowedApplication,
  ALREADY_ENDED_TOAST,
  decidedApplication,
} from './allowed-application.ts'
import { backToQueue } from './back-to-queue.ts'
import type { MembershipPages } from './pages.tsx'

export const CLOSED_TOAST: PageToast = { message: tied`Přihláška je smazaná.`, tone: 'neutral' }

export type CloseDependencies = {
  access: RequestAccess
  admissions: Pick<MembershipAdmissions, 'removeScan' | 'store'>
  memberships: Pick<MembershipStore, 'close' | 'findScan'>
  oneDecisionAtATime: DecisionQueue
  pages: MembershipPages
}

/** The dialog _Uzavřít bez přijetí_ (`23i`), over the application at its own address. */
export function createAskCloseAction({ access, admissions, pages }: CloseDependencies) {
  return createAction(routes.admin.memberships.askClose, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await allowedApplication(access, context, context.params.id)
      if (found instanceof Response) return found
      if ((await admissions.store.find(found.id)) !== null) return backToRequest(found.id)
      return pages.request(context, found.id, { dialog: { kind: 'close' }, status: 200 })
    },
  })
}

/** Deletes the application with its declaration. The applicant gets no message. */
export function createCloseAction(dependencies: CloseDependencies) {
  let { access, admissions, memberships, oneDecisionAtATime } = dependencies
  return createAction(routes.admin.memberships.close, {
    middleware: [requireDecider()],
    handler: (context) =>
      oneDecisionAtATime(context.params.id, async () => {
        let found = await decidedApplication(access, context)
        if (found instanceof Response) return found
        let scan = await memberships.findScan(found.id)
        switch (await memberships.close(found.id)) {
          case 'admitting':
            flashToast(context, CLOSE_WAITS_TOAST)
            return backToRequest(found.id)
          case 'gone':
            return backToQueue(context, ALREADY_ENDED_TOAST)
          case 'closed':
            await admissions.removeScan(scan?.id ?? null)
            return backToQueue(context, CLOSED_TOAST)
        }
      }),
  })
}
