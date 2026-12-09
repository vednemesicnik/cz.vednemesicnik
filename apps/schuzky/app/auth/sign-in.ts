import { isOnDomain, normalizeEmail } from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { GoogleProfile } from '@vednemesicnik/server-kit/sign-in/google.server.ts'

/** The refusals `10a` has a sentence for, as they come in `?error=`. */
export type SignInRefusal = 'domain' | 'oauth'

/** What `10a` can say after `?error=`: a refusal, or a sign-in that ran out. */
export type SignInError = SignInRefusal | 'expired'

export const SIGN_IN_ERRORS: readonly SignInError[] = ['domain', 'expired', 'oauth']

export type SignInDecision =
  | { allowed: true; displayName: string; email: string }
  | { allowed: false; reason: 'domain' }

/**
 * Who Google vouched for, against Schůzky's policy (`10a`, `security.md` § Domain users): a
 * verified address whose account is on the domain, by Google's `hd` and by the address alike.
 * Every account on the domain may sign in; what it may do is decided after.
 */
export function decideSignIn(profile: GoogleProfile, domain: string): SignInDecision {
  let email = normalizeEmail(profile.email)
  let isAllowed =
    profile.emailVerified &&
    profile.hostedDomain?.toLowerCase() === domain &&
    isOnDomain(email, domain)

  if (!isAllowed) return { allowed: false, reason: 'domain' }
  return { allowed: true, displayName: profile.name ?? email, email }
}
