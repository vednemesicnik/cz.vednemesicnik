import { randomBytes } from 'node:crypto'
import { createCookie } from 'remix/cookie'
import { sessionSecrets } from '@vednemesicnik/server-kit/sign-in/environment.ts'

import { type Environment, isProduction } from '../environment.server.ts'

/**
 * `zadosti_request`: where the applicant is between the form and the end (`10b`–`10d`), in their
 * own browser, since the public page has no session (security § Signing in, and who sees what).
 *
 * While the code is awaited it holds a random token, whose SHA-256 is the request's
 * `form_token_hash`: only the browser that sent the form reaches its code step, and a reload or a
 * tab the phone discarded while the person read the e-mail comes back to it. Once the code is
 * entered it holds what `/sent` says instead, for an hour, and the token is gone. `SameSite=Lax`
 * keeps it off a POST from another site.
 */

export type RequestCookieValue =
  | {
      /** A one-time callout for the code step (`10b`), shown once and dropped. */
      notice?: 'resent'
      token: string
    }
  | {
      email: string
      outcome: 'sent' | 'waiting'
      /** When the waiting request was sent, for `10d`. */
      since?: string
      source: string | null
    }

/** As long as an unverified request lives; the code itself is valid for 15 minutes of it. */
const AWAITING_MAX_AGE = 24 * 60 * 60
const OUTCOME_MAX_AGE = 60 * 60

export function createRequestCookie(environment: Environment) {
  let cookie = createCookie('zadosti_request', {
    httpOnly: true,
    path: '/',
    sameSite: 'Lax',
    secrets: sessionSecrets(environment),
    secure: isProduction(environment),
  })

  return {
    /** The value a request carries, or `null` for none, a forged one or one from another shape. */
    async read(request: Request): Promise<RequestCookieValue | null> {
      let raw = await cookie.parse(request.headers.get('Cookie'))
      if (raw === null || raw === '') return null
      try {
        let value = JSON.parse(raw) as unknown
        if (typeof value !== 'object' || value === null) return null
        if ('token' in value && typeof value.token === 'string') return value as RequestCookieValue
        if ('outcome' in value && 'email' in value) return value as RequestCookieValue
        return null
      } catch {
        return null
      }
    },

    /** The `Set-Cookie` line that stores `value`. */
    write(value: RequestCookieValue): Promise<string> {
      let maxAge = 'token' in value ? AWAITING_MAX_AGE : OUTCOME_MAX_AGE
      return cookie.serialize(JSON.stringify(value), { maxAge })
    },
  }
}

export type RequestCookie = ReturnType<typeof createRequestCookie>

/** A new token for the cookie: 32 random bytes, which only its hash outlives on the server. */
export function newFormToken(): string {
  return randomBytes(32).toString('base64url')
}
