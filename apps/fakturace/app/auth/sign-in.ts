import {
  decideDomainSignIn,
  type DomainRefusal,
  type DomainSignInError,
  domainSignInMessage,
  type SignInAdmission,
} from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import type { GoogleProfile } from '@vednemesicnik/server-kit/sign-in/google.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { AccessDecision } from './access.server.ts'
import type { Standing } from './standing.ts'

/** Why somebody on the domain is let no further: in no listed group, or nobody knows. */
export type AccessRefusal = 'notlisted' | 'unavailable'

/** What the sign-in page can say after `?error=` (`9b`). */
export type SignInError = AccessRefusal | DomainSignInError

const SIGN_IN_ERRORS: readonly SignInError[] = [
  'domain',
  'expired',
  'notlisted',
  'oauth',
  'unavailable',
]

/** The reason an address names, or `undefined` for one the page has no sentence for. */
export function readSignInError(value: string | null): SignInError | undefined {
  return SIGN_IN_ERRORS.find((error) => error === value)
}

/** Somebody the sign-in lets in, and where they stand towards the listed groups. */
export type Admission = SignInAdmission & { standing: Standing }

export type SignInDecision =
  | Admission
  | DomainRefusal
  | { allowed: false; email: string; reason: AccessRefusal }

/** Whom the app knows, asked once Google has vouched for an account of the domain. */
export type SignInPolicy = {
  decideAccess(email: string): Promise<AccessDecision>
  isAdministrator(email: string): Promise<boolean>
}

/**
 * Who Google vouched for, against Fakturace's policy: a verified address whose account is on the
 * domain, by Google's `hd` and by the address alike, that is a member of a listed group or an
 * administrator. The domain alone is not enough: every member of the association is on it. An
 * administrator signs in whatever the groups say, since only they can mend the list.
 *
 * The name is the directory's where the membership service gave one, since it is printed on an
 * invoice as whoever issued it.
 */
export async function decideSignIn(
  profile: GoogleProfile,
  domain: string,
  { decideAccess, isAdministrator }: SignInPolicy,
): Promise<SignInDecision> {
  let decision = decideDomainSignIn(profile, domain)
  if (!decision.allowed) return decision

  let { email } = decision
  let [access, administers] = await Promise.all([decideAccess(email), isAdministrator(email)])
  if (access.standing === 'member') {
    let displayName = access.displayName ?? decision.displayName
    return { ...decision, displayName, standing: access.standing }
  }
  return administers
    ? { ...decision, standing: access.standing }
    : { allowed: false, email, reason: refusalOf(access.standing) }
}

/** What somebody who is in no listed group, or whom nobody could check, is refused with. */
export function refusalOf(standing: Exclude<Standing, 'member'>): AccessRefusal {
  return standing === 'outside' ? 'notlisted' : 'unavailable'
}

/**
 * The sentence of a refusal (`9b`).
 *
 * @param options.domain Without the `@`.
 * @param options.refusedEmail The address that was refused, while the session still holds it.
 */
export function signInMessage(
  error: SignInError,
  { domain, refusedEmail }: { domain: string; refusedEmail?: string },
): string {
  switch (error) {
    case 'notlisted':
      return refusedEmail === undefined
        ? tied`Požádejte správce Fakturace o pomoc. Tento účet nemá přístup.`
        : tied`Požádejte správce Fakturace o pomoc. Účet ${refusedEmail} nemá přístup.`
    case 'unavailable':
      return tied`Zkuste se přihlásit za chvíli znovu. Přístup se teď nepodařilo ověřit.`
    default:
      return domainSignInMessage(error, domain)
  }
}
