import { normalizeEmail } from '../sign-in/access-address.ts'

/**
 * Whether a return from Google may become the account an app works as, and how the app's
 * sentences and cards split its address. The sentences themselves stay in each app.
 */

/** What came back from Google, as far as the decision needs it. */
export type ConnectionAttempt = {
  email: string
  hasRefreshToken: boolean
  /** Google's `email_verified`. An address Google does not vouch for names nobody. */
  isEmailVerified: boolean
  scopes: readonly string[]
}

/** The one account an app accepts, and every scope it cannot work without. */
export type ConnectionTerms = { expectedEmail: string; scopes: readonly string[] }

export type ConnectionRefusal =
  | { email: string; reason: 'wrong-account' }
  | { reason: 'failed' }
  | { reason: 'missing-scope' }

export type ConnectionDecision = ({ ok: false } & ConnectionRefusal) | { ok: true }

/**
 * Another account is said first: the permissions of the wrong account would not help, and the
 * address it names is what the person has to change. A missing refresh token cannot happen with
 * `prompt=consent`; if it does, there is nothing to store and nothing to tell but to try again.
 * Neither can an address Google does not vouch for, which is not named back.
 */
export function decideConnection(
  attempt: ConnectionAttempt,
  { expectedEmail, scopes }: ConnectionTerms,
): ConnectionDecision {
  if (!attempt.isEmailVerified) return { ok: false, reason: 'failed' }
  let email = normalizeEmail(attempt.email)
  if (email !== normalizeEmail(expectedEmail)) return { email, ok: false, reason: 'wrong-account' }
  if (!scopes.every((scope) => attempt.scopes.includes(scope))) {
    return { ok: false, reason: 'missing-scope' }
  }
  if (!attempt.hasRefreshToken) return { ok: false, reason: 'failed' }
  return { ok: true }
}

/** `publikace.app@`: the account as the shorter sentences name it. */
export function shortAccount(email: string): string {
  let at = email.indexOf('@')
  return at === -1 ? email : email.slice(0, at + 1)
}

/** The domain part, without the `@`. */
export function accountDomain(email: string): string {
  let at = email.indexOf('@')
  return at === -1 ? '' : email.slice(at + 1)
}
