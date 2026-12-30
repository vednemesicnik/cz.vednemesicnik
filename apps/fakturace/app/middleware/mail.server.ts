import { createContextKey, type Middleware } from 'remix/router'

import type { MailSend } from '../gas/mail-send.server.ts'

/**
 * Read with `context.get(Mail)`, or the `context.mail` shorthand. No default value: reading it
 * before `loadMail()` has run fails loudly.
 */
export const Mail = createContextKey<MailSend>()

/** Puts the service that sends the invoices on the request context. */
export function loadMail(
  mail: MailSend,
): Middleware<{ key: typeof Mail; property: 'mail'; value: MailSend }> {
  return (context, next) => {
    context.set(Mail, mail)
    return next()
  }
}
