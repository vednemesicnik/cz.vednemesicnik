import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
  withPath,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { withoutLinkToken } from '../meetings/links.ts'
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

const withoutToken = withPath(withoutLinkToken)

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with what must
 * never reach a log left out: the queries above and the tokens of a guest's and an open link.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted((url) => withoutToken(url) ?? withoutQuery(url), options)
}
