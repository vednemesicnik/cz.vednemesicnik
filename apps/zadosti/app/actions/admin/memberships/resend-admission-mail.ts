import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { RequestStore } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import type { MembershipAdmissions } from '../../../membership/membership-admissions.server.ts'
import { backToQueue, nextWaitingId } from '../requests/back-to-queue.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import { RESEND_FAILED_TOAST } from '../requests/decision-words.ts'
import type { PageContext } from '../requests/request-access.tsx'
import { ADMISSION_TOASTS } from './admission-words.ts'
import { ALREADY_ENDED_TOAST } from './allowed-application.ts'

/** _Poslat znovu_ of an application the person decides (`23h`). */
export type ResendAdmissionMail = (context: PageContext, requestId: string) => Promise<Response>

/** Sends the e-mail about an admission again with the same key; once it goes, the application goes. */
export function createResendAdmissionMail({
  admissions,
  oneDecisionAtATime,
  requests,
}: {
  admissions: Pick<MembershipAdmissions, 'sendMail' | 'store'>
  oneDecisionAtATime: DecisionQueue
  requests: Pick<RequestStore, 'findVerified' | 'listByState'>
}): ResendAdmissionMail {
  return (context, requestId) =>
    oneDecisionAtATime(requestId, async () => {
      let request = await requests.findVerified(requestId)
      if (request === null) {
        return backToQueue(context, { kind: MEMBERSHIP_KIND, toast: ALREADY_ENDED_TOAST })
      }
      let admission = await admissions.store.find(requestId)
      if (admission === null || admission.rowWrittenAt === null)
        return backToRequest(context, requestId)
      if (await admissions.sendMail(request)) {
        return backToQueue(context, {
          kind: MEMBERSHIP_KIND,
          nextId: await nextWaitingId(requests, request),
          toast: ADMISSION_TOASTS.resent,
        })
      }
      flashToast(context, { message: RESEND_FAILED_TOAST, tone: 'error' })
      return backToRequest(context, requestId)
    })
}
