import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { EnrolmentStore, StoredEnrolment } from '../../../data/enrolments.server.ts'
import type { VerifiedRequest } from '../../../data/requests.server.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import type { EnrolmentQuestion } from '../../../roster/roster.server.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import { alreadyDecidedToast } from '../requests/decision-words.ts'
import type { PageContext, RequestAccess } from '../requests/request-access.tsx'

/** An enrolment somebody is deciding, with what the roster is asked about it. */
export type WaitingEnrolment = {
  enrolment: StoredEnrolment
  id: string
  question: EnrolmentQuestion
  request: VerifiedRequest
}

/**
 * The waiting enrolment at the address of one of its actions. Answers a response instead: as
 * `allowedRequest`, `notFound` for a request of another kind, and the page of one that was decided
 * meanwhile, with a toast that says so where a decision was sent.
 */
export type FindWaitingEnrolment = (
  context: PageContext & { params: { id?: string } },
  options: { isDecision: boolean },
) => Promise<Response | WaitingEnrolment>

export function createFindWaitingEnrolment(dependencies: {
  access: Pick<RequestAccess, 'allowedRequest' | 'notFound'>
  enrolments: Pick<EnrolmentStore, 'find'>
}): FindWaitingEnrolment {
  let { access, enrolments } = dependencies

  return async (context, { isDecision }) => {
    let found = await access.allowedRequest(context, context.params.id)
    if (found instanceof Response) return found
    let { id, kind, request } = found
    let enrolment = kind.id === ENROLMENT_KIND.id ? await enrolments.find(id) : null
    if (enrolment === null) return access.notFound(context)
    if (request.state !== 'waiting') {
      if (isDecision) {
        flashToast(context, { message: alreadyDecidedToast(kind.id), tone: 'neutral' })
      }
      return backToRequest(context, id)
    }
    let { contactEmail, firstName, lastName } = request
    return {
      enrolment,
      id,
      question: { email: contactEmail, name: `${firstName} ${lastName}`, requestId: id },
      request,
    }
  }
}
