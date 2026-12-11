import { type Environment, isProduction } from './environment.ts'

/**
 * Whom a limit per IP address counts.
 *
 * `Fly-Client-IP` is whoever connected to Fly, and Fly overwrites it, so a client cannot set it.
 * That is the visitor only while the app's DNS record is not proxied by Cloudflare: behind the
 * proxy it is Cloudflare's address, and every visitor shares one bucket. An app whose record is
 * proxied has to read the proxy's header instead, believed only with its zone's secret (log
 * 0058). `X-Forwarded-For` can be written by anybody and counts only outside production, where
 * there is no Fly. In production a request without the header shares one bucket rather than
 * getting one per request.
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
