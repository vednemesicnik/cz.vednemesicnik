import { createCookie } from 'remix/cookie'

import { type Environment, isProduction } from '../environment.ts'
import { parseStamp } from '../stamp.ts'
import { sessionSecrets } from './environment.ts'

/** What names an app's cookies and how long its sign-in lasts: the app's policy. */
export type SignInCookieOptions = {
  /** How long a sign-in lasts, from the moment it happened. */
  lifetime: Temporal.Duration
  /**
   * Where the browser sends the cookies, `/` by default. An app whose sign-in covers only part
   * of it narrows them to that part, so its other pages never receive them.
   */
  path?: string
  /** The app's name, which prefixes its cookies: `<prefix>_session`. */
  prefix: string
}

/**
 * The session cookie: only the id travels, the contents are a row in the database.
 *
 * `Lax` rather than `Strict`, because the return from Google is a top-level navigation from
 * accounts.google.com, and a strict cookie would not come with it.
 */
export function createSessionCookie(environment: Environment, options: SignInCookieOptions) {
  return createCookie(`${options.prefix}_session`, {
    httpOnly: true,
    maxAge: options.lifetime.total({ unit: 'seconds' }),
    path: options.path ?? '/',
    sameSite: 'Lax',
    secrets: sessionSecrets(environment),
    secure: isProduction(environment),
  })
}

/**
 * When the sign-in in this browser ends, kept beside the session so that a browser whose
 * session is gone can tell why.
 *
 * It holds the expiry instant and nothing about the person. A request with no session whose
 * marker has passed is an expiry; a marker still in the future means the session was ended
 * early — the account removed, signed out elsewhere — and gets no message; no marker is a first
 * visit.
 *
 * It outlives the session by thirty days, because a marker gone together with the session could
 * tell nothing: the browser would forget it at the very moment it is needed.
 */
export function createSignedInUntilCookie(environment: Environment, options: SignInCookieOptions) {
  return createCookie(`${options.prefix}_signed_in_until`, {
    httpOnly: true,
    maxAge: options.lifetime.total({ unit: 'seconds' }) + 30 * 24 * 60 * 60,
    path: options.path ?? '/',
    sameSite: 'Lax',
    secrets: sessionSecrets(environment),
    secure: isProduction(environment),
  })
}

export type SignedInUntilCookie = ReturnType<typeof createSignedInUntilCookie>

/**
 * What the marker says about a request that has no sign-in: `none` when there is no marker (a
 * first visit, or after signing out), `expired` when its time has passed, `ended-early` when it
 * is still ahead and the session ended before its time.
 */
export type SignInEnd = 'ended-early' | 'expired' | 'none'

/** Reads the marker the request brought, against `now`. */
export async function readSignInEnd(
  cookie: SignedInUntilCookie,
  request: Request,
  now: Temporal.Instant,
): Promise<SignInEnd> {
  let until = parseStamp(await cookie.parse(request.headers.get('Cookie')))
  if (until === null) return 'none'
  return Temporal.Instant.compare(until, now) <= 0 ? 'expired' : 'ended-early'
}

/** The `Set-Cookie` line that forgets the marker: at sign-out, and once its end has been told. */
export function forgetSignInEnd(cookie: SignedInUntilCookie): Promise<string> {
  return cookie.serialize('', { maxAge: 0 })
}

/**
 * Says that the next sign-in in this browser is one the person chooses in Google's account
 * chooser: while it lasts, a request without a session goes to the sign-in page rather than to
 * Google silently. A sign-out sets it for the sign-in's lifetime, so signing out does not sign
 * the person straight back in; a silent attempt sets it for `SILENT_ATTEMPT_PAUSE`, so one that
 * failed is not tried again on every request; a sign-in of either kind forgets it.
 */
export function createChooseAccountCookie(environment: Environment, options: SignInCookieOptions) {
  return createCookie(`${options.prefix}_choose_account`, {
    httpOnly: true,
    maxAge: options.lifetime.total({ unit: 'seconds' }),
    path: options.path ?? '/',
    sameSite: 'Lax',
    secrets: sessionSecrets(environment),
    secure: isProduction(environment),
  })
}

export type ChooseAccountCookie = ReturnType<typeof createChooseAccountCookie>

/** Whether the request brought the marker, so its sign-in must be a chosen one. */
export async function choosesAccount(cookie: ChooseAccountCookie, request: Request) {
  return (await cookie.parse(request.headers.get('Cookie'))) === '1'
}

/** The `Set-Cookie` line of the marker, for `duration` or the cookie's own lifetime. */
export function chooseAccountFor(
  cookie: ChooseAccountCookie,
  duration?: Temporal.Duration,
): Promise<string> {
  let props = duration === undefined ? undefined : { maxAge: duration.total({ unit: 'seconds' }) }
  return cookie.serialize('1', props)
}

/** The `Set-Cookie` line that forgets the marker, once somebody has signed in. */
export function forgetChooseAccount(cookie: ChooseAccountCookie): Promise<string> {
  return cookie.serialize('', { maxAge: 0 })
}
