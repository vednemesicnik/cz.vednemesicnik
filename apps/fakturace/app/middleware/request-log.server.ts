import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { routes } from '../routes.ts'

/*
 * The queries left out: Google's callback, whose `code` and `state` are the sign-in in progress
 * and whose refusal the controller's own `[auth]` line tells; the sign-in's two pages, whose
 * `redirectTo` may carry a path somebody was headed to; and the pages with a search and the
 * business register, whose query may be a customer's name or number.
 */
const withoutPrivateQuery = withoutQueryOf([
  ...[
    routes.auth.google.callback,
    routes.auth.google.start,
    routes.auth.signIn,
    routes.customers.index,
    routes.invoices.index,
    routes.registry.lookup,
  ].map((path) => path.href()),
  `/${routes.customers.recurrencePick.pattern.toJSON().pathname}`,
])

/** The kit's request log with the queries above left out. */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(withoutPrivateQuery, options)
}
