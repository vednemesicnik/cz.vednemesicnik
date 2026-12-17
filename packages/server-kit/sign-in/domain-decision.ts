import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { isOnDomain, normalizeEmail } from './access-address.ts'
import type { GoogleProfile } from './google.server.ts'

/** What a sign-in page can say after `?error=` when the domain alone decides who signs in. */
export type DomainSignInError = 'domain' | 'expired' | 'oauth'

export const DOMAIN_SIGN_IN_ERRORS: readonly DomainSignInError[] = ['domain', 'expired', 'oauth']

/**
 * The sentence for an account off the domain, the same in every app's sign-in (`10a`).
 *
 * @param domain - Without the `@`.
 */
export function domainRefusalMessage(domain: string): string {
  return tied`Vyberte účet Google, který spolek založil na doméně @${domain}.`
}

/**
 * What every app's sign-in page says after one of `DOMAIN_SIGN_IN_ERRORS`; an app with refusals
 * of its own words those itself.
 *
 * @param domain - Without the `@`.
 */
export function domainSignInMessage(error: DomainSignInError, domain: string): string {
  switch (error) {
    case 'domain':
      return domainRefusalMessage(domain)
    case 'expired':
      return tied`Přihlášení vypršelo. Přihlaste se znovu a pokračujte tam, kde jste skončili.`
    case 'oauth':
      return tied`Zkuste přihlášení přes Google znovu.`
  }
}

/** Somebody the sign-in lets in: the address lower-cased, the name Google gave or the address. */
export type SignInAdmission = { allowed: true; displayName: string; email: string }

/** A sign-in refused because the account is not the domain's. */
export type DomainRefusal = { allowed: false; email: string; reason: 'domain' }

/**
 * Whether Google vouched for an account of the domain: a verified address whose account is on it
 * by Google's `hd` and by the address alike, since an address on the domain alone could be a
 * personal Google account registered with it. With no domain configured, nobody is.
 *
 * @param domain - Without the `@`, lower-cased.
 */
export function decideDomainSignIn(
  profile: GoogleProfile,
  domain: string,
): DomainRefusal | SignInAdmission {
  let email = normalizeEmail(profile.email)
  let isAllowed =
    profile.emailVerified &&
    profile.hostedDomain?.toLowerCase() === domain &&
    isOnDomain(email, domain)

  if (!isAllowed) return { allowed: false, email, reason: 'domain' }
  return { allowed: true, displayName: profile.name ?? email, email }
}
