import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { routes } from '../routes.ts'

/*
 * The queries left out: Google's callback, whose `code` and `state` are the sign-in in progress
 * and whose refusal the controller's own `[auth]` line tells, the sign-in's two pages, whose
 * `redirectTo` may carry a path somebody was headed to; and an archive's, since what somebody
 * looks for there may be a person's name.
 */
const withoutPrivateQuery = withoutQueryOf([
  routes.google.callback.href(),
  routes.signIn.href(),
  routes.google.start.href(),
  `/${routes.archive.pattern.toJSON().pathname}`,
])

/** The kit's request log with the queries above left out. */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(withoutPrivateQuery, options)
}
