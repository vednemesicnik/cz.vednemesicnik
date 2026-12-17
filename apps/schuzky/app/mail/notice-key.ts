import type { Notice } from './send-notice.server.ts'

/**
 * The idempotency key of one e-mail, the same for every attempt at it, so the mail service
 * delivers it once. It is made once, when the e-mail's row in `notices` is written, and kept there
 * as `mail_key`: every attempt sends the key the row holds, never one made again. It carries the
 * row's id, which no other e-mail has.
 */
export function noticeKey(meetingKey: string, kind: Notice['kind'], noticeId: string): string {
  return `${meetingKey}:${kind}:${noticeId}`
}
