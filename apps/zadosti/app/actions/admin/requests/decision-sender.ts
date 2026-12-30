import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { newsroomMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import type {
  DecisionOutcome,
  RequestStore,
  VerifiedRequest,
} from '../../../data/requests.server.ts'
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
  decision: DecisionOutcome,
) => Promise<boolean>

export function createDecisionSender(dependencies: {
  /** Who answers a question about an account. */
  adminEmail: string
  /** `AUTHORIZED_DOMAIN`, where the newsroom's address is. */
  domain: string
  enrolments: Pick<EnrolmentStore, 'find'>
  mailer: Mailer
  requests: Pick<RequestStore, 'markDecisionMailed' | 'recordMailFailed'>
}): SendDecision {
  let { adminEmail, domain, enrolments, mailer, requests } = dependencies

  async function messageOf(...[request, decision]: Parameters<SendDecision>) {
    let { contactEmail, id, kind, rowid } = request
    let decided = { contactEmail, decision, rowid }
    if (kind !== ENROLMENT_KIND.id) {
      return decisionEmail({ replyTo: adminEmail, request: decided })
    }
    let enrolment = await enrolments.find(id)
    return enrolmentDecisionEmail({
      replyTo: newsroomMailbox(domain),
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
