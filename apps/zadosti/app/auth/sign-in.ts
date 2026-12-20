import {
  decideDomainSignIn,
  type DomainRefusal,
  type SignInAdmission,
} from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import type { GoogleProfile } from '@vednemesicnik/server-kit/sign-in/google.server.ts'

import type { SignInStanding } from './access.server.ts'

/** The refusals `20a` has a sentence for, as they come in `?error=`. */
export type SignInRefusal = 'domain' | 'not-admin' | 'oauth' | 'unavailable'

/** What `20a` can say after `?error=`: a refusal, or a sign-in that ran out. */
export type SignInError = SignInRefusal | 'expired'

export const SIGN_IN_ERRORS: readonly SignInError[] = [
  'domain',
  'expired',
  'not-admin',
  'oauth',
  'unavailable',
]

export type SignInDecision =
  | DomainRefusal
  | SignInAdmission
  | { allowed: false; email: string; reason: 'not-admin' | 'unavailable' }

/**
 * Who Google vouched for, against Žádosti's policy (`20a`): a verified address whose account is on
 * the domain, by Google's `hd` and by the address alike, and then the administrator or somebody
 * who decides a kind of request (`app/auth/access.server.ts`). The domain alone is not enough:
 * every member of the association is on it. Somebody whose groups could not be asked is told to
 * try again, never let in.
 */
export async function decideSignIn(
  profile: GoogleProfile,
  domain: string,
  standingOf: (email: string) => Promise<SignInStanding>,
): Promise<SignInDecision> {
  let decision = decideDomainSignIn(profile, domain)
  if (!decision.allowed) return decision
  let standing = await standingOf(decision.email)
  if (standing !== 'allowed') return { allowed: false, email: decision.email, reason: standing }
  return decision
}
