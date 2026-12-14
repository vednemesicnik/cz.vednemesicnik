import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { PendingEmail } from '../data/meetings.server.ts'
import type { NoticeStore } from '../data/notices.server.ts'
import { noticeKey } from './notice-key.ts'
import type { Notice, NoticeMeeting, SendNotice, SendResult } from './send-notice.server.ts'
import { guestLink, meetingLink } from '../meetings/links.ts'

export type EmailSending = ReturnType<typeof createEmailSending>

/*
 * A page waits for its e-mails, and the proxy in front of the app closes a connection that stays
 * silent for a minute. One send takes the mail service a few seconds and gives up after 15, so 59
 * of them go several at once, well under the 30 that Apps Script runs side by side for one
 * account, and none starts so late that the page would not answer in time.
 */
const SENDS_AT_ONCE = 8
const LAST_START_MS = 40_000

/** The sending of a meeting's e-mails to many people, with a record of each. */
export function createEmailSending({
  clock = () => performance.now(),
  notices,
  origin,
  reportError,
  sendNotice,
}: {
  /** Milliseconds that only grow; the suite hands in its own. */
  clock?: () => number
  notices: Pick<NoticeStore, 'mark'>
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}) {
  /**
   * Sends e-mails several at once and records how the line answered each; never throws. One whose
   * turn comes too late is not sent and counts as failed. `name` says in a report what did not
   * leave, beside the meeting alone: never an address or a link.
   */
  async function deliver<Pending extends PendingEmail>(
    key: string,
    name: string,
    emails: readonly Pending[],
    noticeOf: (email: Pending, link: string) => Notice,
  ): Promise<{ failed: number[]; sent: number }> {
    let startedAt = clock()
    let failed = new Set<number>()
    let waiting = [...emails]

    async function sendNext(): Promise<void> {
      for (let email = waiting.shift(); email !== undefined; email = waiting.shift()) {
        let link =
          email.token === null ? meetingLink(origin, key) : guestLink(origin, key, email.token)
        let answer: SendResult | { ok: false; reason: 'too late' } =
          clock() - startedAt > LAST_START_MS
            ? { ok: false, reason: 'too late' }
            : await sendNotice(noticeOf(email, link))
        await notices.mark(email.noticeId, answer.ok ? 'sent' : 'failed')
        if (answer.ok) continue
        failed.add(email.noticeId)
        reportError(new Error(`${name} of meeting ${key} not sent: ${answer.reason}`), 'mail')
      }
    }

    await Promise.all(Array.from({ length: SENDS_AT_ONCE }, sendNext))
    return {
      failed: emails.map((email) => email.noticeId).filter((id) => failed.has(id)),
      sent: emails.length - failed.size,
    }
  }

  function sendInvitations(
    organiser: { email: string; name: string },
    meeting: NoticeMeeting,
    invitations: readonly PendingEmail[],
  ): Promise<{ failed: number[]; sent: number }> {
    return deliver(meeting.key, 'Invitation', invitations, (invitation, link) => ({
      idempotencyKey: noticeKey(meeting.key, 'invitation', invitation.noticeId),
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
