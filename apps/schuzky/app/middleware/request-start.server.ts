import { createContextKey, type Middleware } from 'remix/router'

/**
 * When the request reached the app, on `performance.now()`. A page that sends many e-mails stops
 * starting them a while after it (`PAGE_LAST_START_MS`), whatever the middleware and the page did
 * before them.
 */
export const RequestStart = createContextKey<number | undefined>(undefined)

export function markRequestStart(): Middleware {
  return (context, next) => {
    context.set(RequestStart, performance.now())
    return next()
  }
}
