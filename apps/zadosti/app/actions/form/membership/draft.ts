import type { StoredMembership } from '../../../data/memberships.server.ts'
import type { UnverifiedRequest } from '../../../data/requests.server.ts'
import { shownBirthDate } from '../../../domain/birth-date.ts'
import { hashSecret } from '../../../domain/code.ts'
import type { MembershipFormValues } from '../../../domain/membership-form.ts'

/** An application whose address is proved, waiting in its applicant's browser for the signature. */
export type Draft = {
  membership: StoredMembership & { addressVerifiedAt: Temporal.Instant }
  request: UnverifiedRequest
  /** The cookie's token, which the browser is known by. */
  token: string
}

/** A stored application as its form shows it. */
export function detailsOf(
  request: UnverifiedRequest,
  membership: StoredMembership,
): MembershipFormValues {
  return {
    address: membership.address,
    birthDate: shownBirthDate(membership.birthDate),
    email: request.contactEmail,
    firstName: request.firstName,
    lastName: request.lastName,
    phone: membership.phone,
  }
}

/**
 * What the upload's form carries of the details its page showed, so that a sheet signed before a
 * correction in another tab is told from a new one.
 */
export function fingerprintOf(details: MembershipFormValues): string {
  return hashSecret(JSON.stringify(details))
}
