import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  type LogRedaction,
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { GUEST_LINK_PATH, SHARED_LINK_PATH } from '../meetings/links.ts'
import { routes } from '../routes.ts'

/*
 * The queries left out: Google's two callbacks, whose `code` and `state` are the sign-in or the
 * account's consent in progress and whose refusal the controller's own `[auth]` or `[account]` line
 * tells; the invitee search, whose text is
 * a name somebody typed; and the sign-in's two pages, whose `redirectTo` carries an open link
 * through the sign-in.
 */
const withoutQuery = withoutQueryOf([
  routes.google.callback.href(),
  routes.settings.account.callback.href(),
  routes.meetings.directory.href(),
  routes.signIn.href(),
  routes.google.start.href(),
])

/** A link's path loses its token: `/m/{key}/i/…` or `/m/{key}/o/…`, whatever follows. */
function withoutToken(path: RegExp): LogRedaction {
  return ({ pathname }) => {
    let match = path.exec(pathname)
    if (match === null) return null
    let [whole, kept = ''] = match
    return (message) => message.replaceAll(whole, `${kept}…`)
  }
}

const REDACTIONS: readonly LogRedaction[] = [
  withoutQuery,
  withoutToken(GUEST_LINK_PATH),
  withoutToken(SHARED_LINK_PATH),
]

/** Every redaction that applies to a request, one after the other. */
function redaction(url: URL): ((message: string) => string) | null {
  let applied = REDACTIONS.map((each) => each(url)).filter((each) => each !== null)
  if (applied.length === 0) return null
  return (message) => applied.reduce((text, each) => each(text), message)
}

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with what must
 * never reach a log left out: the queries above and the tokens of a guest's and an open link.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(redaction, options)
}
