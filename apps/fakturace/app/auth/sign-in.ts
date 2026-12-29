import {
  decideDomainSignIn,
  type DomainRefusal,
  type DomainSignInError,
  domainSignInMessage,
  type SignInAdmission,
} from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import type { GoogleProfile } from '@vednemesicnik/server-kit/sign-in/google.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { AccessDecision, AccessRefusal } from './access.server.ts'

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

export type SignInDecision =
  | DomainRefusal
  | SignInAdmission
  | { allowed: false; email: string; reason: AccessRefusal }

/**
 * Who Google vouched for, against Fakturace's policy: a verified address whose account is on the
 * domain, by Google's `hd` and by the address alike, and then a member of the group. The domain
 * alone is not enough: every member of the association is on it.
 *
 * The name is the directory's where the membership service gave one, since it is printed on an
 * invoice as whoever issued it.
 */
export async function decideSignIn(
  profile: GoogleProfile,
  domain: string,
  decideAccess: (email: string) => Promise<AccessDecision>,
): Promise<SignInDecision> {
  let decision = decideDomainSignIn(profile, domain)
  if (!decision.allowed) return decision

  let access = await decideAccess(decision.email)
  if (!access.allowed) return { allowed: false, email: decision.email, reason: access.reason }
  return { ...decision, displayName: access.displayName ?? decision.displayName }
}

/**
 * The sentence of a refusal (`9b`).
 *
 * @param options.domain Without the `@`.
 * @param options.refusedEmail The address the group refused, while the session still holds it.
 */
export function signInMessage(
  error: SignInError,
  { domain, refusedEmail }: { domain: string; refusedEmail?: string },
): string {
  switch (error) {
    case 'notlisted':
      return refusedEmail === undefined
        ? tied`Požádejte správce domény o přidání do skupiny pro Fakturaci. Účet nemá přístup.`
        : tied`Požádejte správce domény o přidání do skupiny pro Fakturaci. Účet ${refusedEmail} nemá přístup.`
    case 'unavailable':
      return tied`Zkuste se přihlásit za chvíli znovu. Přístup se teď nepodařilo ověřit.`
    default:
      return domainSignInMessage(error, domain)
  }
}
