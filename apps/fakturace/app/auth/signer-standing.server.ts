import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { AccessGroupStore } from '../data/access-groups.server.ts'
import type { SignerStanding } from '../domain/scheduled-act.ts'

/** Where the person who signs for the association, or is to, stands now, by their address. */
export type AskSignerStanding = (email: string) => Promise<SignerStanding>

/**
 * The rule over the listed groups for somebody who is not at a screen, asked anew every time.
 *
 * A group that is not on the domain has no members, so it counts as a no. For a sign-in the same
 * answer is a "don't know" (`access.server.ts`), since telling a person they are in no group would be
 * a guess; here it would hold up the invoices of a group somebody has deleted.
 */
export function createSignerStanding(
  answers: Pick<GroupAnswers, 'ask'>,
  groups: Pick<AccessGroupStore, 'emails'>,
): AskSignerStanding {
  return async (email) => {
    let listed = [...(await groups.emails())]
    let given = await Promise.all(listed.map((group) => answers.ask(email, group, { renew: true })))

    if (given.some(({ status }) => status === 'member')) return 'member'
    return given.some(({ status }) => status === 'unavailable') ? 'unverified' : 'outside'
  }
}
