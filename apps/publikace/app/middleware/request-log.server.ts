import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  type LogRedaction,
  logRequests as logRedacted,
  withoutQueryOf,
  withPath,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'
import {
  firstSegmentOf,
  firstSegments,
  segmentsOf,
} from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from '../routes.ts'
import { withoutLinkKey } from './public-link.server.ts'

/*
 * Google's two callbacks, whose `code` and `state` are the sign-in or the connection in progress,
 * and the sign-in's two pages, whose `redirectTo` carries a search of the roster through the
 * sign-in. The whole query goes, because nothing in it is worth a line: a refusal is told by the
 * controller's own `[auth]` or `[drive]` line.
 */
const withoutSignInQuery = withoutQueryOf([
  routes.auth.google.callback.href(),
  routes.auth.google.start.href(),
  routes.auth.signIn.href(),
  routes.settings.account.callback.href(),
])

const ROSTER_SEGMENTS = new Set(firstSegments(routes.newsroom))

/** The roster's search is a name or an address somebody typed, on the list and on every dialog. */
const withoutRosterSearch: LogRedaction = (url) =>
  ROSTER_SEGMENTS.has(firstSegmentOf(url.pathname))
    ? withoutQueryOf([segmentsOf(url.pathname).join('/')])(url)
    : null

const withoutKey = withPath(withoutLinkKey)

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with what
 * Publikace's lines lose: a shared link's key, which whoever holds it can use from anywhere,
 * the search of the roster, and the query of the sign-in.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(
    (url) => withoutKey(url) ?? withoutRosterSearch(url) ?? withoutSignInQuery(url),
    options,
  )
}
