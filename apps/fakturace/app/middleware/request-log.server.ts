import type { LoggerOptions, logger } from 'remix/middleware/logger'
import {
  logRequests as logRedacted,
  withoutQueryOf,
} from '@vednemesicnik/server-kit/middleware/request-log.ts'

import { routes } from '../routes.ts'

/*
 * The queries left out: Google's two callbacks, the sign-in's and the app account's, whose `code`
 * and `state` are the consent in progress and whose refusal their own log lines tell; the
 * sign-in's two pages, whose `redirectTo` may carry a path somebody was headed to; and the pages
 * with a search and the business register, whose query may be a customer's name or number. A question
 * about an invoice carries the search of the list it was asked on, so no page of invoices keeps its
 * query, whichever act is added.
 */
const withoutPrivateQuery = withoutQueryOf([
  ...[
    routes.auth.google.callback,
    routes.auth.google.start,
    routes.auth.signIn,
    routes.customers.index,
    routes.registry.lookup,
    routes.settings.account.callback,
  ].map((path) => path.href()),
  ...[routes.customers.recurrence.pick, ...Object.values(routes.invoices)].map(
    (route) => `/${route.pattern.toJSON().pathname}`,
  ),
])

/** The kit's request log with the queries above left out. */
export function logRequests(options: LoggerOptions = {}): ReturnType<typeof logger> {
  return logRedacted(withoutPrivateQuery, options)
}
