import { createAction } from 'remix/router'
import { flashToast, type PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import type { MembershipAdmissions } from '../../../membership/membership-admissions.server.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToQueue, nextWaitingId } from '../requests/back-to-queue.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import type { RequestAccess } from '../requests/request-access.tsx'
import { CLOSE_WAITS_TOAST } from './admission-words.ts'
import {
  allowedApplication,
  ALREADY_ENDED_TOAST,
  decidedApplication,
} from './allowed-application.ts'
import type { MembershipPages } from './pages.tsx'

export const CLOSED_TOAST: PageToast = { message: tied`Přihláška je smazaná.`, tone: 'neutral' }

export type CloseDependencies = {
  access: RequestAccess
  admissions: Pick<MembershipAdmissions, 'removeScan' | 'store'>
  memberships: Pick<MembershipStore, 'close' | 'findScan'>
  oneDecisionAtATime: DecisionQueue
  pages: MembershipPages
  requests: Pick<RequestStore, 'listByState'>
}

/** The dialog _Uzavřít bez přijetí_ (`23i`), over the application at its own address. */
export function createAskCloseAction({ access, admissions, pages }: CloseDependencies) {
  return createAction(routes.admin.memberships.askClose, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await allowedApplication(access, context, context.params.id)
      if (found instanceof Response) return found
      if ((await admissions.store.find(found.id)) !== null) return backToRequest(context, found.id)
      return pages.request(context, found.id, { dialog: { kind: 'close' }, status: 200 })
    },
  })
}

/** Deletes the application with its declaration. The applicant gets no message. */
export function createCloseAction(dependencies: CloseDependencies) {
  let { access, admissions, memberships, oneDecisionAtATime, requests } = dependencies
  return createAction(routes.admin.memberships.close, {
    middleware: [requireDecider()],
    handler: (context) =>
      oneDecisionAtATime(context.params.id, async () => {
        let found = await decidedApplication(access, context)
        if (found instanceof Response) return found
        let { id, request } = found
        async function leave(toast: PageToast): Promise<Response> {
          let nextId = await nextWaitingId(requests, request)
          return backToQueue(context, { kind: MEMBERSHIP_KIND, nextId, toast })
        }
        let scan = await memberships.findScan(id)
        switch (await memberships.close(id)) {
          case 'admitting':
            flashToast(context, CLOSE_WAITS_TOAST)
            return backToRequest(context, id)
          case 'gone':
            return leave(ALREADY_ENDED_TOAST)
          case 'closed':
            await admissions.removeScan(scan?.id ?? null)
            return leave(CLOSED_TOAST)
        }
      }),
  })
}
