import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { PendingEmail } from '../data/meetings.server.ts'
import type { NoticeStore } from '../data/notices.server.ts'
import { noticeKey } from './notice-key.ts'
import type { Notice, NoticeMeeting, SendNotice, SendResult } from './send-notice.server.ts'
import { guestLink, meetingLink } from '../meetings/links.ts'

export type EmailSending = ReturnType<typeof createEmailSending>

/*
 * One send takes the mail service a few seconds, and a meeting may have 59 of them, so several go
 * at once: well under the 30 that Apps Script runs side by side for one account.
 */
const SENDS_AT_ONCE = 8

/**
 * How long after its request began a page still starts an e-mail. The proxy in front of the app
 * closes a connection that stays silent for a minute, and the last send gives up after 15 seconds.
 * Counted from the request, not the first e-mail: groups, people and a new token may take half a
 * minute before it.
 */
export const PAGE_LAST_START_MS = 40_000

/** The sending of a meeting's e-mails to many people, with a record of each. */
export function createEmailSending({
  clock = () => performance.now(),
  lastStartMs = Infinity,
  notices,
  origin,
  reportError,
  sendNotice,
}: {
  /** Milliseconds that only grow; the suite hands in its own. */
  clock?: () => number
  /** When the last e-mail may start, for a page that waits; left out where nobody does. */
  lastStartMs?: number
  notices: Pick<NoticeStore, 'mark'>
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}) {
  /**
   * Sends e-mails several at once and records how the line answered each; never throws. One whose
   * turn comes `lastStartMs` after `startedAt` is not sent and counts as failed. `name` says in a
   * report what did not leave, beside the meeting alone: never an address or a link.
   *
   * @param startedAt When the page's request began, on `clock`; now where it is left out.
   */
  async function deliver<Pending extends PendingEmail>(
    key: string,
    name: string,
    emails: readonly Pending[],
    noticeOf: (email: Pending, link: string) => Notice,
    startedAt: number = clock(),
  ): Promise<{ failed: number[]; sent: number }> {
    let failed = new Set<number>()
    let waiting = [...emails]

    async function sendNext(): Promise<void> {
      for (let email = waiting.shift(); email !== undefined; email = waiting.shift()) {
        let link =
          email.token === null ? meetingLink(origin, key) : guestLink(origin, key, email.token)
        let answer: SendResult | { ok: false; reason: 'too late' } =
          clock() - startedAt > lastStartMs
            ? { ok: false, reason: 'too late' }
            : await sendNotice(noticeOf(email, link))
        try {
          await notices.mark(email.noticeId, answer.ok ? 'sent' : 'failed')
        } catch {
          /* The others go on; without its record this one reads as not confirmed. */
          reportError(new Error(`${name} of meeting ${key}: its record was not saved`), 'mail')
        }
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
    startedAt?: number,
  ): Promise<{ failed: number[]; sent: number }> {
    return deliver(
      meeting.key,
      'Invitation',
      invitations,
      (invitation, link) => ({
        idempotencyKey: noticeKey(meeting.key, 'invitation', invitation.noticeId),
        isGuest: invitation.isGuest,
        kind: 'invitation',
        link,
        meeting,
        organiser,
        to: invitation.email,
      }),
      startedAt,
    )
  }

  return { deliver, sendInvitations }
}
