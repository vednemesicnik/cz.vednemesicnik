import type { StoredMembership } from '../../../data/memberships.server.ts'
import type { UnverifiedRequest } from '../../../data/requests.server.ts'
import { shownBirthDate } from '../../../domain/birth-date.ts'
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
