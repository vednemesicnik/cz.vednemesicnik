import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { PendingEmail } from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { Notice, NoticeMeeting, SendNotice } from '../../mail/send-notice.server.ts'
import { guestLink, meetingLink } from '../../meetings/links.ts'

export type EmailSending = ReturnType<typeof createEmailSending>

/** The sending of a meeting's e-mails to many people, with a record of each. */
export function createEmailSending({
  notices,
  origin,
  reportError,
  sendNotice,
}: {
  notices: Pick<NoticeStore, 'mark'>
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}) {
  /**
   * Sends e-mails one by one and records how the line answered each; never throws. `name` says in
   * a report what did not leave, beside the meeting alone: never an address or a link.
   */
  async function deliver<Pending extends PendingEmail>(
    key: string,
    name: string,
    emails: readonly Pending[],
    noticeOf: (email: Pending, link: string) => Notice,
  ): Promise<{ failed: number[]; sent: number }> {
    let sent = 0
    let failed: number[] = []
    for (let email of emails) {
      let link =
        email.token === null ? meetingLink(origin, key) : guestLink(origin, key, email.token)
      let answer = await sendNotice(noticeOf(email, link))
      await notices.mark(email.noticeId, answer.ok ? 'sent' : 'failed')
      if (answer.ok) {
        sent += 1
      } else {
        failed.push(email.noticeId)
        reportError(new Error(`${name} of meeting ${key} not sent: ${answer.reason}`), 'mail')
      }
    }
    return { failed, sent }
  }

  function sendInvitations(
    organiser: { email: string; name: string },
    meeting: NoticeMeeting,
    invitations: readonly PendingEmail[],
  ): Promise<{ failed: number[]; sent: number }> {
    return deliver(meeting.key, 'Invitation', invitations, (invitation, link) => ({
      idempotencyKey: `${meeting.key}:invitation:${invitation.inviteeId}`,
      isGuest: invitation.isGuest,
      kind: 'invitation',
      link,
      meeting,
      organiser,
      to: invitation.email,
    }))
  }

  return { deliver, sendInvitations }
}
