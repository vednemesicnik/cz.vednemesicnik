import type { Mailer, MailMessage } from './mailer.server.ts'

/**
 * The mail service for an app's suite and its fake app: it keeps every message it was handed, so a
 * test or a person on `/_fake` can read it, and it can be made to fail as the real one
 * does, with `ok: false` and nothing sent, or to answer slowly, so a page's wait can be seen.
 */
export type FakeMailer = {
  /** Every message accepted, oldest first. */
  readonly sent: readonly MailMessage[]
  /** Whether the next sends fail. */
  fail(isFailing: boolean): void
  readonly isFailing: boolean
  /** Whether the next sends take `SLOW_MAIL_MS` before they answer. */
  slow(isSlow: boolean): void
  readonly isSlow: boolean
  /** How many sends were asked for, the ones still waiting and the failed included. */
  readonly asked: number
  send: Mailer
}

/* Long enough to see a wait that shows after 300 ms, well short of the real client's 15 s. */
export const SLOW_MAIL_MS = 2000

export function createFakeMailer(): FakeMailer {
  let sent: MailMessage[] = []
  let isFailing = false
  let isSlow = false
  let asked = 0

  return {
    get asked() {
      return asked
    },
    get isFailing() {
      return isFailing
    },
    get isSlow() {
      return isSlow
    },
    sent,
    fail(value) {
      isFailing = value
    },
    slow(value) {
      isSlow = value
    },
    async send(message) {
      asked += 1
      if (isSlow) await new Promise((resolve) => setTimeout(resolve, SLOW_MAIL_MS))
      if (isFailing) return { error: 'server_error', ok: false }
      // As the real one: a key it has seen answers ok and mails nobody.
      if (sent.some((each) => each.idempotencyKey === message.idempotencyKey)) return { ok: true }
      sent.push(message)
      return { ok: true }
    },
  }
}
