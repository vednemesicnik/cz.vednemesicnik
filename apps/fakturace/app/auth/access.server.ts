import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { AccessGroupStore } from '../data/access-groups.server.ts'
import type { Standing } from './standing.ts'

export type AccessDecision =
  /** `displayName` is what the membership service calls them, or `null` when it sent no name. */
  { displayName: string | null; standing: 'member' } | { standing: Exclude<Standing, 'member'> }

export type AccessRule = {
  /**
   * Where `email` stands now, from the kept answers where they hold (`createGroupAnswers`).
   *
   * @param options.renew Asks the service even while a yes or a no is kept, for a sign-in.
   */
  decide(email: string, options?: { renew?: boolean }): Promise<AccessDecision>
}

/** The first yes among the answers, or `null` when none of them is one. */
function firstMembership(answers: readonly Promise<MembershipAnswer>[]) {
  let memberships = answers.map(async (asked) => {
    let answer = await asked
    if (answer.status !== 'member') throw new Error('Not a member of this group.')
    return answer
  })
  return Promise.any(memberships).catch(() => null)
}

/**
 * The rule over the listed groups. Every group is asked at once and the first yes decides, so a
 * group that cannot be asked never holds up the member of another. With no group listed everybody
 * is outside.
 */
export function createAccess(
  answers: GroupAnswers,
  groups: Pick<AccessGroupStore, 'emails'>,
): AccessRule {
  return {
    async decide(email, { renew = false } = {}) {
      let listed = [...(await groups.emails())]
      let asked = listed.map((group) => answers.ask(email, group, { renew }))

      let membership = await firstMembership(asked)
      if (membership !== null) return { displayName: membership.displayName, standing: 'member' }

      let isOutside = (await Promise.all(asked)).every(({ status }) => status === 'not-member')
      return { standing: isOutside ? 'outside' : 'unverified' }
    },
  }
}
