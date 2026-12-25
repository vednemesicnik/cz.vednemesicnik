import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { membershipMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { MembershipStore, Submission } from '../../../data/memberships.server.ts'
import type { FailedMail, RequestStore } from '../../../data/requests.server.ts'
import type { ScanFiles } from '../../../data/scan-files.server.ts'
import type { ScanType } from '../../../domain/declaration-scan.ts'
import { now } from '../../../domain/time.ts'
import { membershipNoticeEmail } from '../../../mail/membership-notice-email.server.ts'
import { membershipReceivedEmail } from '../../../mail/membership-received-email.server.ts'
import { routes } from '../../../routes.ts'
import type { Draft } from './draft.ts'

export type SenderDependencies = {
  /** The association's domain, without the `@`. */
  domain: string
  /** The kind's group, as Settings hold it now. */
  group(): Promise<string | undefined>
  mailer: Mailer
  memberships: Pick<MembershipStore, 'submit'>
  /** `APP_ORIGIN`, for the link in the notice. */
  origin: string
  reportError: ReportError
  requests: Pick<RequestStore, 'recordMailFailed'>
  scanFiles: Pick<ScanFiles, 'remove' | 'write'>
}

export type Sent =
  | Submission
  /** The file or its row could not be stored: the application is still the applicant's draft. */
  | { outcome: 'unsaved' }

/**
 * Sends an application with its signed declaration: the file first, then the row that makes the
 * application wait, then the e-mails. A file whose row was not written is taken away again, and one
 * that could not be is left to the hourly sweep.
 */
export function createSender({
  domain,
  group,
  mailer,
  memberships,
  origin,
  reportError,
  requests,
  scanFiles,
}: SenderDependencies) {
  async function store(
    { membership, request }: Draft,
    { bytes, type }: { bytes: Uint8Array; type: ScanType },
    tokenHash: string,
  ): Promise<Sent & { sentAt: Temporal.Instant }> {
    let sentAt = now()
    let id = newRowId()
    let isStored = false
    try {
      await scanFiles.write(id, bytes)
      let { address, birthDate, phone } = membership
      let { firstName, lastName } = request
      let details = { address, birthDate, firstName, lastName, phone }
      let scan = { details, id, size: bytes.byteLength, type }
      let submission = await memberships.submit(request, scan, sentAt, { tokenHash })
      isStored = submission.outcome === 'sent'
      return { ...submission, sentAt }
    } catch (error) {
      console.error('A signed declaration was not stored', error)
      reportError(error, 'request')
      return { outcome: 'unsaved', sentAt }
    } finally {
      if (!isStored) await scanFiles.remove(id).catch((error) => reportError(error, 'data'))
    }
  }

  /** The applicant's confirmation (`11n`) and the group's notice (`11o`); each may fail alone. */
  async function tell({ request }: Draft, applicationCode: string, sentAt: Temporal.Instant) {
    let { contactEmail, id } = request
    let received = await mailer(
      membershipReceivedEmail({
        applicationCode,
        replyTo: membershipMailbox(domain),
        requestId: id,
        to: contactEmail,
      }),
    )
    if (!received.ok) await recordFailure(id, 'received')

    let to = await group()
    if (to === undefined) return
    let href = origin + routes.admin.requests.show.href({ id })
    let notice = await mailer(membershipNoticeEmail({ href, requestId: id, sentAt, to }))
    if (!notice.ok) await recordFailure(id, 'notice')
  }

  function recordFailure(requestId: string, mail: FailedMail) {
    return requests.recordMailFailed(requestId, mail, now())
  }

  return async function send(
    draft: Draft,
    declaration: { bytes: Uint8Array; type: ScanType },
    tokenHash: string,
  ): Promise<Sent> {
    let { sentAt, ...sent } = await store(draft, declaration, tokenHash)
    /* Only the submit that stored it tells anybody: one e-mail for an application. */
    if (sent.outcome === 'sent') await tell(draft, sent.applicationCode, sentAt)
    return sent
  }
}
