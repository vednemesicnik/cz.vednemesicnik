import { type Environment, isProduction } from '../../environment.server.ts'

/**
 * Whom the limit of forms per IP address counts (product § Limits).
 *
 * `Fly-Client-IP` is whoever connected to Fly, and Fly overwrites it, so a client cannot set it.
 * Účty's DNS record is not proxied by Cloudflare (architecture § The stack), so that is the
 * applicant. `X-Forwarded-For` can be written by anybody and counts only outside production,
 * where there is no Fly. In production a request without the header shares one bucket rather
 * than getting one per request.
 */
export function clientAddress(request: Request, environment: Environment): string {
  let flyClient = request.headers.get('Fly-Client-IP')?.trim()
  if (flyClient) return flyClient
  if (!isProduction(environment)) {
    let forwarded = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()
    return forwarded || 'local'
  }
  return 'unknown'
}
