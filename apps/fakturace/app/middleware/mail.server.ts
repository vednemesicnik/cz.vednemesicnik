import { createContextKey, type Middleware } from 'remix/router'

import { createMailSend } from '../gas/environment.server.ts'
import type { MailSend } from '../gas/mail-send.server.ts'

/**
 * Read with `context.get(Mail)`, or the `context.mail` shorthand.
 *
 * No default value, for the reason `Repository` and `Documents` have none: reading it
 * before `loadMail()` has run should fail loudly rather than hand back a primitive
 * nobody configured — which outside production means one that writes to `tmp/` and
 * reports success.
 */
export const Mail = createContextKey<MailSend>()

let shared: MailSend | null = null

/**
 * The one sender the process posts through, built on first use.
 *
 * Memoised rather than module-level so that importing this file does not build a
 * primitive as a side effect. `loadMail()` is called while the router is being built,
 * which is what keeps `createMailSend`'s promise that a production process missing
 * `GAS_MAIL_SEND_URL` dies at boot rather than at the first invoice somebody sends.
 */
export function defaultMailSend(): MailSend {
  shared ??= createMailSend()
  return shared
}

/**
 * Puts the sender on the request context.
 *
 * One instance per process: it holds a URL and a secret and nothing belonging to a
 * person. Passing an explicit one is how a test gets a stand-in that mails nobody.
 */
export function loadMail(
  mail: MailSend = defaultMailSend(),
): Middleware<{ key: typeof Mail; property: 'mail'; value: MailSend }> {
  return (context, next) => {
    context.set(Mail, mail)
    return next()
  }
}
