import type { GoogleProfile } from '@vednemesicnik/server-kit/sign-in/google.server.ts'

import { emailDomain, normalizeEmail } from '../domain/email.ts'

/** The refusals `20a` has a sentence for, as they come in `?error=`. */
export type SignInRefusal = 'domain' | 'not-admin' | 'oauth'

/** What `20a` can say after `?error=`: a refusal, or a sign-in that ran out. */
export type SignInError = SignInRefusal | 'expired'

export const SIGN_IN_ERRORS: readonly SignInError[] = ['domain', 'expired', 'not-admin', 'oauth']

export type SignInDecision =
  | { allowed: true; displayName: string; email: string }
  | { allowed: false; email: string; reason: 'domain' | 'not-admin' }

/**
 * Who Google vouched for, against Účty's policy (`20a`): a verified address whose account is on
 * the domain, by Google's `hd` and by the address alike, and then one named in the list. The
 * domain alone is not enough: every member of the association is on it.
 */
export async function decideSignIn(
  profile: GoogleProfile,
  domain: string,
  isListed: (email: string) => Promise<boolean>,
): Promise<SignInDecision> {
  let email = normalizeEmail(profile.email)
  let isOnDomain =
    domain !== '' &&
    profile.emailVerified &&
    profile.hostedDomain?.toLowerCase() === domain &&
    emailDomain(email) === domain

  if (!isOnDomain) return { allowed: false, email, reason: 'domain' }
  if (!(await isListed(email))) return { allowed: false, email, reason: 'not-admin' }
  return { allowed: true, displayName: profile.name ?? email, email }
}
