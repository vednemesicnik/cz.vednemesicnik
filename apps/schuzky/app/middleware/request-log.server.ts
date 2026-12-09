import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  type LogRedaction,
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { GUEST_LINK_PATH } from '../meetings/links.ts'
import { routes } from '../routes.ts'

/*
 * The queries left out: Google's callback, whose `code` and `state` are the sign-in in progress
 * and whose refusal the controller's own `[auth]` line tells, and the invitee search, whose text
 * is a name somebody typed.
 */
const withoutQuery = withoutQueryOf([
  routes.google.callback.href(),
  routes.meetings.directory.href(),
])

/** A guest's personal link loses its token: `/m/{key}/i/…`, whatever follows. */
const withoutGuestToken: LogRedaction = ({ pathname }) => {
  let match = GUEST_LINK_PATH.exec(pathname)
  if (match === null) return null
  let [whole, kept = ''] = match
  return (message) => message.replaceAll(whole, `${kept}…`)
}

/** Both redactions, one after the other, for a request either applies to. */
function redaction(url: URL): ((message: string) => string) | null {
  let first = withoutQuery(url)
  let second = withoutGuestToken(url)
  if (first === null) return second
  if (second === null) return first
  return (message) => second(first(message))
}

/**
 * The kit's request log (`@vednemesicnik/server-kit/middleware/request-log.ts`) with what must
 * never reach a log left out: the queries above and a guest's token.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(redaction, options)
}
