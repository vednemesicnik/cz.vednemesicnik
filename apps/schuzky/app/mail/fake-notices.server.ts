import { createFakeMailer } from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { createNoticeLine } from './notice-line.server.ts'
import type { Notice, SendNotice } from './send-notice.server.ts'

/** Whether the fake mail service takes e-mails or fails them, switched on `/_fake`. */
export type FakeNoticesMode = 'answers' | 'fails'

/**
 * The app's own mail line over a fake mail service, for the suite and the fake app: every e-mail
 * is rendered as it would leave, and kept both as the app asked for it and as it was sent. A
 * failed e-mail is not kept.
 */
export function createFakeNotices() {
  let mailer = createFakeMailer()
  let line = createNoticeLine(mailer.send)
  let outbox: Notice[] = []

  let send: SendNotice = async (notice) => {
    /* A key the service has seen is answered and mails nobody. */
    let isRepeat = outbox.some(({ idempotencyKey }) => idempotencyKey === notice.idempotencyKey)
    let result = await line(notice)
    if (result.ok && !isRepeat) outbox.push(notice)
    return result
  }

  return {
    /** What the mail service sent, newest last: the e-mails of `outbox`, rendered. */
    get messages(): readonly MailMessage[] {
      return mailer.sent
    },
    get mode(): FakeNoticesMode {
      return mailer.isFailing ? 'fails' : 'answers'
    },
    /** What the app asked to send and was sent, newest last. */
    get outbox(): readonly Notice[] {
      return outbox
    },
    send,
    setMode(next: FakeNoticesMode) {
      mailer.fail(next === 'fails')
    },
  }
}

export type FakeNotices = ReturnType<typeof createFakeNotices>
