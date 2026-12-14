import type { Notice } from './send-notice.server.ts'

/**
 * The idempotency key of one e-mail, the same for every attempt at it, so the mail service
 * delivers it once. It carries the id of the e-mail's row in `notices`, which is never given
 * again: an invitee's is, once they are removed, and the next person invited would then go
 * without their e-mail.
 */
export function noticeKey(meetingKey: string, kind: Notice['kind'], noticeId: number): string {
  return `${meetingKey}:${kind}:${noticeId}`
}
