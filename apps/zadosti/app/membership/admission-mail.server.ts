import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { membershipMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'

import type { RequestStore, VerifiedRequest } from '../data/requests.server.ts'
import type { MembershipStore } from '../data/memberships.server.ts'
import { now } from '../domain/time.ts'
import { membershipAdmittedEmail } from '../mail/membership-admitted-email.server.ts'
import type { EndAdmission } from './end-admission.server.ts'

/**
 * Tells the applicant that the association admitted them and then deletes the application, which
 * nothing holds here any more. A failed e-mail leaves it, with a line in its history.
 *
 * @returns Whether the mail service took the e-mail.
 */
export type SendAdmissionMail = (
  request: Pick<VerifiedRequest, 'contactEmail' | 'id'>,
) => Promise<boolean>

export function createAdmissionMail({
  domain,
  end,
  mailer,
  memberships,
  requests,
}: {
  /** `AUTHORIZED_DOMAIN`, where the leadership's mailbox is. */
  domain: string
  end: EndAdmission
  mailer: Mailer
  memberships: Pick<MembershipStore, 'find'>
  requests: Pick<RequestStore, 'recordMailFailed'>
}): SendAdmissionMail {
  return async ({ contactEmail, id }) => {
    let membership = await memberships.find(id)
    if (membership === null) throw new Error('An application lacks its details')
    let { ok } = await mailer(
      membershipAdmittedEmail({
        applicationCode: membership.applicationCode,
        replyTo: membershipMailbox(domain),
        requestId: id,
        to: contactEmail,
      }),
    )
    if (ok) await end(id)
    else await requests.recordMailFailed(id, 'done', now())
    return ok
  }
}
