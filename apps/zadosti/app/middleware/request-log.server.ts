import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { routes } from '../routes.ts'

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with the query of
 * Google's two callbacks left out: their `code` and `state` are a sign-in or a consent in progress,
 * and a refusal is told by a line of its own.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(
    withoutQueryOf([
      routes.admin.google.callback.href(),
      routes.admin.settings.account.callback.href(),
    ]),
    options,
  )
}
