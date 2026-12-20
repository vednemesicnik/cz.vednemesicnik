import {
  decideDomainSignIn,
  type DomainRefusal,
  type SignInAdmission,
} from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import type { GoogleProfile } from '@vednemesicnik/server-kit/sign-in/google.server.ts'

/** The refusals `20a` has a sentence for, as they come in `?error=`. */
export type SignInRefusal = 'domain' | 'not-admin' | 'oauth'

/** What `20a` can say after `?error=`: a refusal, or a sign-in that ran out. */
export type SignInError = SignInRefusal | 'expired'

export const SIGN_IN_ERRORS: readonly SignInError[] = ['domain', 'expired', 'not-admin', 'oauth']

export type SignInDecision =
  | DomainRefusal
  | SignInAdmission
  | { allowed: false; email: string; reason: 'not-admin' }

/**
 * Who Google vouched for, against Žádosti's policy (`20a`): a verified address whose account is on
 * the domain, by Google's `hd` and by the address alike, and then one named in the list. The
 * domain alone is not enough: every member of the association is on it.
 */
export async function decideSignIn(
  profile: GoogleProfile,
  domain: string,
  isListed: (email: string) => Promise<boolean>,
): Promise<SignInDecision> {
  let decision = decideDomainSignIn(profile, domain)
  if (!decision.allowed) return decision
  if (!(await isListed(decision.email))) {
    return { allowed: false, email: decision.email, reason: 'not-admin' }
  }
  return decision
}
