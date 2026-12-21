import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
  withPath,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { routes } from '../routes.ts'
import { withoutLinkKey } from './public-link.server.ts'

/*
 * Google's two callbacks, whose `code` and `state` are the sign-in or the connection in progress.
 * The whole query goes, because nothing in it is worth a line: a refusal is told by the
 * controller's own `[auth]` or `[drive]` line.
 */
const withoutCallbackQuery = withoutQueryOf([
  routes.auth.google.callback.href(),
  routes.settings.account.callback.href(),
])

const withoutKey = withPath(withoutLinkKey)

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with what
 * Publikace's lines lose: a shared link's key, which whoever holds it can use from anywhere,
 * and the query of Google's callbacks.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted((url) => withoutKey(url) ?? withoutCallbackQuery(url), options)
}
