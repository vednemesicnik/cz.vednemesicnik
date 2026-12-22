import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { Decision, RequestStore, VerifiedRequest } from '../../../data/requests.server.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { decisionEmail } from '../../../mail/decision-email.server.ts'
import { enrolmentDecisionEmail } from '../../../mail/enrolment-decision-email.server.ts'

/**
 * Sends the e-mail about a stored decision and records how it went: when the mail service took
 * it, or a `mail_failed` row. Answers whether it went. A failed one never undoes the decision.
 */
export type SendDecision = (
  request: Pick<VerifiedRequest, 'contactEmail' | 'id' | 'kind' | 'rowid'>,
  decision: Decision,
) => Promise<boolean>

export function createDecisionSender(dependencies: {
  /** Who answers a question about an account. */
  adminEmail: string
  enrolments: Pick<EnrolmentStore, 'find'>
  /** Who answers a question about an enrolment. */
  kindGroups: Pick<KindGroupStore, 'all'>
  mailer: Mailer
  requests: Pick<RequestStore, 'markDecisionMailed' | 'recordMailFailed'>
}): SendDecision {
  let { adminEmail, enrolments, kindGroups, mailer, requests } = dependencies

  async function messageOf(...[request, decision]: Parameters<SendDecision>) {
    let { contactEmail, id, kind, rowid } = request
    let decided = { contactEmail, decision, rowid }
    if (kind !== ENROLMENT_KIND.id) {
      return decisionEmail({ replyTo: adminEmail, request: decided })
    }
    let [groups, enrolment] = await Promise.all([kindGroups.all(), enrolments.find(id)])
    return enrolmentDecisionEmail({
      replyTo: groups.get(ENROLMENT_KIND.id) ?? adminEmail,
      request: decided,
      roles: enrolment?.acceptance?.roles ?? [],
    })
  }

  return async (request, decision) => {
    let result = await mailer(await messageOf(request, decision))
    if (result.ok) await requests.markDecisionMailed(request.id, now())
    else await requests.recordMailFailed(request.id, decision.kind, now())
    return result.ok
  }
}
