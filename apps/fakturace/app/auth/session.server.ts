import { createCookie } from 'remix/cookie'

import type { AccountId } from '../domain/account.ts'
import { sessionSecrets } from './environment.server.ts'

/**
 * How long a sign-in lasts.
 *
 * Read twice — by the cookie below and by the store, which stamps `expires_at` from it —
 * so that the browser and the row cannot disagree about when a session is over. A cookie
 * outliving its row would answer as anonymous; a row outliving its cookie would be listed
 * as a live sign-in nobody could reach.
 */
export const SESSION_LIFETIME_HOURS = 12

/**
 * The session cookie.
 *
 * Only the session id travels in it; the contents are a row in `fakturace.sqlite`. That is
 * what makes signing out an act rather than a hope — and what lets `/settings/account`
 * list the sign-ins an account holds and end one of them.
 *
 * `sameSite: 'lax'` rather than `'strict'`: the Google OAuth callback is a
 * top-level navigation from accounts.google.com, and a strict cookie would not be
 * sent with it — the sign-in would loop forever.
 */
export const sessionCookie = createCookie('billing_session', {
  httpOnly: true,
  maxAge: 60 * 60 * SESSION_LIFETIME_HOURS,
  path: '/',
  sameSite: 'Lax',
  secrets: sessionSecrets(),
  secure: process.env.NODE_ENV === 'production',
})

/** Session key holding the signed-in editor. */
export const EDITOR_SESSION_KEY = 'editor'

/**
 * Session key holding what the browser said about itself when it signed in.
 *
 * In the session bag rather than handed to the store, because a `SessionStorage` is given
 * the cookie and the session and never the request — and `asyncContext()` sits below
 * `session()`, so the request is not reachable from a save either. The store lifts these
 * two into their columns, which keeps the row a function of the session alone.
 */
export const DEVICE_SESSION_KEY = 'device'

/** Session key holding the message shown on the sign-in page after a refusal. */
export const SIGN_IN_ERROR_KEY = 'signInError'

/**
 * Session key holding when the sign-out happened, for the eyebrow on `/sign-in?signedout=1`.
 *
 * In the session rather than a second query parameter: the address map gives `/sign-in`
 * exactly `next · error · signedout`, and the redirect is the only thing that knows the
 * time — the page it lands on is a moment later and, on a refresh, an hour.
 */
export const SIGNED_OUT_AT_KEY = 'signedOutAt'

/**
 * How long an authorization decision is trusted before it is checked again.
 *
 * Ten minutes, mirroring the Apps Script cache. Somebody removed from the group
 * loses access within ten minutes, and in exchange the app is not asking the
 * Directory API on every single request.
 */
export const AUTHORIZATION_TTL_MS = 10 * 60 * 1000

/** What is actually stored in the session for a signed-in editor. */
export type StoredEditor = {
  authorizedUntil: number
  displayName: string
  email: string
  id: AccountId
}

/** What is stored under `DEVICE_SESSION_KEY`, and what the store projects into columns. */
export type StoredDevice = {
  ip: string | null
  userAgent: string | null
}
