import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  type LogRedaction,
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'
import { segmentsOf } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from '../routes.ts'

/*
 * The queries left out: Google's callback, whose `code` and `state` are the sign-in in progress
 * and whose refusal the controller's own `[auth]` line tells, and the sign-in's two pages, whose
 * `redirectTo` may carry a path somebody was headed to.
 */
const withoutSignInQuery = withoutQueryOf([
  routes.google.callback.href(),
  routes.signIn.href(),
  routes.google.start.href(),
])

const ARCHIVE_PATTERN = `/${routes.archive.pattern.toJSON().pathname}`

/** What somebody looks for in an archive may be a person's name: the whole query goes. */
const withoutArchiveSearch: LogRedaction = (url) => {
  let segments = segmentsOf(url.pathname)
  let isArchive = segments.length > 2 && segments.with(2, ':key').join('/') === ARCHIVE_PATTERN
  return isArchive ? withoutQueryOf([segments.join('/')])(url) : null
}

/** The kit's request log with the queries above left out. */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted((url) => withoutArchiveSearch(url) ?? withoutSignInQuery(url), options)
}
