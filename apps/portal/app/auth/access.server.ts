import type { Keeper } from '../data/keeper.server.ts'
import type { Membership } from '../domain/membership.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { membership } from './membership.server.ts'

/**
 * The person's membership, which decides what a page shows them, and the keeper a store checks it
 * again as, inside the transaction of a change (`security.md` § Who may change what).
 */
export async function accessOf(
  context: Parameters<typeof membership>[0],
  person: SignedInPerson,
): Promise<{ keeper: Keeper; membership: Membership }> {
  let found = await membership(context)
  return {
    keeper: { email: person.email, groups: found.sections.map(({ groupEmail }) => groupEmail) },
    membership: found,
  }
}
