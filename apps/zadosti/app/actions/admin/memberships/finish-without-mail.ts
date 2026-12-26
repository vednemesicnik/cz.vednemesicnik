import { createAction } from 'remix/router'

import type { RequestStore } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import type { MembershipAdmissions } from '../../../membership/membership-admissions.server.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToQueue, nextWaitingId } from '../requests/back-to-queue.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import type { RequestAccess } from '../requests/request-access.tsx'
import { allowedApplication, decidedApplication } from './allowed-application.ts'
import { CLOSED_TOAST } from './close-application.ts'
import type { MembershipPages } from './pages.tsx'

export type FinishDependencies = {
  access: RequestAccess
  admissions: Pick<MembershipAdmissions, 'end' | 'store'>
  oneDecisionAtATime: DecisionQueue
  pages: MembershipPages
  requests: Pick<RequestStore, 'listByState'>
}

/** The dialog _Dokončit bez e-mailu_ (`23h`), once only the e-mail is left. */
export function createAskFinishAction({ access, admissions, pages }: FinishDependencies) {
  return createAction(routes.admin.memberships.askFinish, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await allowedApplication(access, context, context.params.id)
      if (found instanceof Response) return found
      let admission = await admissions.store.find(found.id)
      if (admission === null || admission.rowWrittenAt === null)
        return backToRequest(context, found.id)
      return pages.request(context, found.id, { dialog: { kind: 'finish' }, status: 200 })
    },
  })
}

/** Deletes an application whose admission stands in the members' sheet, its e-mail unsent. */
export function createFinishAction(dependencies: FinishDependencies) {
  let { access, admissions, oneDecisionAtATime, requests } = dependencies
  return createAction(routes.admin.memberships.finish, {
    middleware: [requireDecider()],
    handler: (context) =>
      oneDecisionAtATime(context.params.id, async () => {
        let found = await decidedApplication(access, context)
        if (found instanceof Response) return found
        let admission = await admissions.store.find(found.id)
        if (admission === null || admission.rowWrittenAt === null)
          return backToRequest(context, found.id)
        await admissions.end(found.id)
        return backToQueue(context, {
          kind: MEMBERSHIP_KIND,
          nextId: await nextWaitingId(requests, found.request),
          toast: CLOSED_TOAST,
        })
      }),
  })
}
