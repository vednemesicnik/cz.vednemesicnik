import { logger, type LoggerOptions } from 'remix/middleware/logger'

import { routes } from '../routes.ts'

/**
 * Remix's `logger()`, with the query of Google's callback left out of the line: its `code` and
 * `state` are the sign-in in progress, and logs leave the machine on Fly.io. The whole query
 * goes, because nothing in it is worth a line; a refusal is told by the controller's own
 * `[auth]` line.
 *
 * The logger offers no hook for the path, only the finished line, so that request gets a `log`
 * that replaces its own `%path` (the pathname followed by the query) rather than a pattern that
 * would guess where a code is.
 */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  let log = options.log ?? console.log
  let everyRequest = logger(options)
  let callback = routes.admin.google.callback.href()

  return (context, next) => {
    let { pathname, search } = context.url
    if (pathname !== callback || search === '') return everyRequest(context, next)
    let redacted = logger({
      ...options,
      log: (message) => log(message.replaceAll(pathname + search, pathname)),
    })
    return redacted(context, next)
  }
}
