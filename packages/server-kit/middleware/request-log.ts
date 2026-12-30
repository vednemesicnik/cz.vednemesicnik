import { logger, type LoggerOptions } from 'remix/middleware/logger'

import { segmentsOf } from './path-scope.ts'

/**
 * What a log line about this request must lose: a function that rewrites the finished line, or
 * `null` when the line is logged as it is. The app decides, by the request's URL.
 */
export type LogRedaction = (url: URL) => ((message: string) => string) | null

/**
 * Remix's `logger()`, with whatever the app's `redaction` says left out of the line: a Google
 * callback's `code` and `state`, a shared link's key. Logs are read and exported for other
 * reasons, and on Fly.io they leave the machine.
 *
 * The logger offers no hook for the path, only the finished line, so a request to redact gets a
 * `log` that rewrites that request's own string (`%path` is the pathname followed by the query)
 * rather than a pattern that would guess where a secret is. The same `log` is `context.logger`,
 * so whatever a controller logs for that request loses it too.
 */
export function logRequests(
  redaction: LogRedaction,
  options: LoggerOptions = {},
): ReturnType<typeof logger> {
  let log = options.log ?? console.log
  let everyRequest = logger(options)
  return (context, next) => {
    let redact = redaction(context.url)
    if (redact === null) return everyRequest(context, next)
    let redactedRequest = logger({ ...options, log: (message) => log(redact(message)) })
    return redactedRequest(context, next)
  }
}

/*
 * The replacement is a function in both redactions below: in a replacement string `$&` stands for
 * what was matched, so an address with those characters would put its secret back into the line.
 */

/** The redaction that drops the whole query, for the app that decides itself where. */
export const withoutQuery: LogRedaction = ({ pathname, search }) =>
  search === '' ? null : (message) => message.replaceAll(pathname + search, () => pathname)

/**
 * A redaction that drops the whole query of the paths given, Google's callbacks among them. The
 * path is compared decoded, as the router reads it.
 *
 * @param paths A segment such as `:id` stands for any one segment, as in a route's pattern.
 */
export function withoutQueryOf(paths: Iterable<string>): LogRedaction {
  let leftOut = [...paths].map((path) => path.split('/'))
  function isLeftOut(pathname: string): boolean {
    let segments = segmentsOf(pathname)
    return leftOut.some(
      (path) =>
        path.length === segments.length &&
        path.every((segment, index) => segment.startsWith(':') || segment === segments[index]),
    )
  }
  return (url) => (isLeftOut(url.pathname) ? withoutQuery(url) : null)
}

/**
 * A redaction that writes the request's path as `rewrite` returns it, for a link whose key stands
 * in the path. A path that comes back unchanged is logged as it is.
 */
export function withPath(rewrite: (pathname: string) => string): LogRedaction {
  return ({ pathname }) => {
    let rewritten = rewrite(pathname)
    return rewritten === pathname
      ? null
      : (message) => message.replaceAll(pathname, () => rewritten)
  }
}
