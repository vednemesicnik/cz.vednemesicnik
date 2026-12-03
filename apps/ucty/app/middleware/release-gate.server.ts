import type { Middleware } from 'remix/router'

import type { Environment } from '../environment.server.ts'
import { isUnreleased } from '@vednemesicnik/server-kit/environment.ts'

/**
 * Until `ucty-v1.0.0` the whole app is unreleased: in production every path, a static file and
 * an asset included, answers 404 as if the app were not there. The PR that releases the first
 * version takes this out of the router.
 */
export function releaseGate(environment: Environment): Middleware {
  let isOpen = isUnreleased(environment)
  return (_context, next) => (isOpen ? next() : new Response('Not Found', { status: 404 }))
}
