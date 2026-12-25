import { randomBytes } from 'node:crypto'
import { createCookie } from 'remix/cookie'
import { sessionSecrets } from '@vednemesicnik/server-kit/sign-in/environment.ts'

import { DRAFT_KEPT_FOR } from '../domain/membership-form.ts'
import { type Environment, isProduction } from '../environment.server.ts'
import { routes } from '../routes.ts'

/**
 * Where the applicant is between a public form and its end (`10b`–`10d`, `10m`), in their own
 * browser, since the public page has no session (security § Signing in, and who sees what).
 *
 * While the code is awaited it holds a random token, whose SHA-256 is the request's
 * `form_token_hash`: only the browser that sent the form reaches its code step, and a reload or a
 * tab the phone discarded while the person read the e-mail comes back to it. Once the code is
 * entered it holds what `/sent` says instead, for an hour, and the token is gone. `SameSite=Lax`
 * keeps it off a POST from another site. Each form has a cookie of its own, so two requests of
 * different kinds asked for at once do not lose each other.
 */

export type RequestCookieValue =
  | {
      /** The code was right and the request still waits for its applicant (membership, `10t`). */
      isProven?: true
      /** A one-time callout for the code step (`10b`) or the signature (`10v`), shown once and dropped. */
      notice?: 'corrected' | 'resent'
      token: string
    }
  | {
      /** What an application for membership is named by (`10w`). */
      applicationCode?: string
      email: string
      outcome: 'sent' | 'waiting'
      /** When the waiting request was sent, for `10d`. */
      since?: string
      source: string | null
      /** The year a donation confirmation was asked for (`10m`). */
      year?: number
    }

/** As long as an unverified request lives; the code itself is valid for 15 minutes of it. */
const AWAITING_MAX_AGE = 24 * 60 * 60
/** As long as an application whose address was proved waits for its signed declaration. */
const PROVEN_MAX_AGE = DRAFT_KEPT_FOR.total('seconds')
const OUTCOME_MAX_AGE = 60 * 60

/** The account's form. The path stays the whole app's: a browser would keep a second one beside it. */
export const ACCOUNT_COOKIE = { name: 'zadosti_request', path: '/' }

/** The donation's form, sent to its own pages only. */
export const DONATION_COOKIE = { name: 'zadosti_donation', path: routes.form.donation.index.href() }

/** The enrolment's form, sent to its own pages only. */
export const ENROLMENT_COOKIE = {
  name: 'zadosti_enrolment',
  path: routes.form.enrolment.index.href(),
}

/** The application for membership, sent to its own pages only. */
export const MEMBERSHIP_COOKIE = {
  name: 'zadosti_membership',
  path: routes.form.membership.index.href(),
}

function maxAgeOf(value: RequestCookieValue): number {
  if (!('token' in value)) return OUTCOME_MAX_AGE
  return value.isProven === true ? PROVEN_MAX_AGE : AWAITING_MAX_AGE
}

export function createRequestCookie(
  environment: Environment,
  { name, path }: { name: string; path: string },
) {
  let cookie = createCookie(name, {
    httpOnly: true,
    path,
    sameSite: 'Lax',
    secrets: sessionSecrets(environment),
    secure: isProduction(environment),
  })

  return {
    /** The `Set-Cookie` line that forgets the browser's place. */
    clear(): Promise<string> {
      return cookie.serialize('', { maxAge: 0 })
    },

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
      return cookie.serialize(JSON.stringify(value), { maxAge: maxAgeOf(value) })
    },
  }
}

export type RequestCookie = ReturnType<typeof createRequestCookie>

/** A new token for the cookie: 32 random bytes, which only its hash outlives on the server. */
export function newFormToken(): string {
  return randomBytes(32).toString('base64url')
}
