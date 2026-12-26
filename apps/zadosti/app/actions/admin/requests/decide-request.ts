import { flashToast, type PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { DecisionInput, RequestStore, VerifiedRequest } from '../../../data/requests.server.ts'
import { now } from '../../../domain/time.ts'
import { backToRequest } from './back-to-request.ts'
import type { SendDecision } from './decision-sender.ts'
import { alreadyDecidedToast, decisionWords } from './decision-words.ts'
import type { PageContext, RequestAccess } from './request-access.tsx'

/**
 * Writes a decision and only then sends its e-mail, so a failed e-mail never undoes it. A request
 * another window decided first keeps that decision, and the page says so.
 *
 * @param report What the page says instead of how the e-mail went, when something else matters
 *   more; an e-mail that did not go still has its callout there (`20p`).
 */
export type DecideRequest = (
  context: PageContext,
  request: VerifiedRequest,
  input: DecisionInput,
  report?: PageToast,
) => Promise<Response>

export function createDecideRequest(dependencies: {
  access: Pick<RequestAccess, 'notFound'>
  requests: Pick<RequestStore, 'decide'>
  sendDecision: SendDecision
}): DecideRequest {
  let { access, requests, sendDecision } = dependencies

  return async (context, request, input, report) => {
    let person = context.auth.identity
    let at = now()
    let record = await requests.decide(request.id, input, person.id, at)
    if (record.outcome === 'gone') return access.notFound(context)
    if (record.outcome === 'decided') {
      flashToast(context, { message: alreadyDecidedToast(request.kind), tone: 'neutral' })
      return backToRequest(context, request.id)
    }
    let isSent = await sendDecision(request, {
      ...input,
      at,
      by: person.displayName,
      mailedAt: null,
    })
    let words = decisionWords(request.kind, input.kind)
    flashToast(
      context,
      report ??
        (isSent
          ? { message: words.sentToast, tone: 'neutral' }
          : { message: words.failedToast, tone: 'error' }),
    )
    return backToRequest(context, request.id)
  }
}
