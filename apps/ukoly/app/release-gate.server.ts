import { type Environment, isUnreleased } from './environment.server.ts'

type Answer = (request: Request) => Promise<Response>

/**
 * Until `ukoly-v1.0.0` the whole app is unreleased: in production every path, a static file and an
 * asset included, answers a bare 404 as if the app were not there.
 *
 * It wraps the app's finished `fetch`, the error pages included. Under them a person would get
 * Úkoly's error page, without the stylesheet the gate holds back and with a way on that ends in
 * the same 404.
 */
export function releaseGate(environment: Environment, answer: Answer): Answer {
  if (isUnreleased(environment)) return answer
  return async () => new Response('Not Found', { status: 404 })
}
