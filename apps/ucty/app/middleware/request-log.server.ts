import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { routes } from '../routes.ts'

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with the query of
 * Google's callback left out: its `code` and `state` are the sign-in in progress, and a refusal
 * is told by the controller's own `[auth]` line.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(withoutQueryOf([routes.admin.google.callback.href()]), options)
}
