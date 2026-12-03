import type { Mailer, MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

/**
 * The mail service for the suite and the fake app: it keeps every message it was handed, so a
 * test or a person on `/_fake` can read the code, and it can be made to fail as the real one
 * does, with `ok: false` and nothing sent.
 */
export type FakeMailer = {
  /** Every message accepted, oldest first. */
  readonly sent: readonly MailMessage[]
  /** Whether the next sends fail. */
  fail(isFailing: boolean): void
  readonly isFailing: boolean
  send: Mailer
}

export function createFakeMailer(): FakeMailer {
  let sent: MailMessage[] = []
  let isFailing = false

  return {
    get isFailing() {
      return isFailing
    },
    sent,
    fail(value) {
      isFailing = value
    },
    async send(message) {
      if (isFailing) return { error: 'server_error', ok: false }
      // As the real one: a key it has seen answers ok and mails nobody.
      if (sent.some((each) => each.idempotencyKey === message.idempotencyKey)) return { ok: true }
      sent.push(message)
      return { ok: true }
    },
  }
}
