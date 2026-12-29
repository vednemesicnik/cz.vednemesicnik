import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

/*
 * Who gets in: the members of one Google group, and nobody while the group cannot be checked
 * (security § Who gets in).
 */

/** Why the group lets somebody no further: not in it, or nobody knows. */
export type AccessRefusal = 'notlisted' | 'unavailable'

export type AccessDecision =
  /** `displayName` is what the membership service calls them, or `null` when it sent no name. */
  { allowed: false; reason: AccessRefusal } | { allowed: true; displayName: string | null }

export type AccessRule = {
  /**
   * Whether `email` may be in the app now, from the kept answers where they hold
   * (`createGroupAnswers`).
   *
   * @param options.renew Asks the service even while a yes or a no is kept, for a sign-in.
   */
  decide(email: string, options?: { renew?: boolean }): Promise<AccessDecision>
}

/**
 * @param group `AUTHORIZED_GROUP`. Without one nobody gets in, and the service is not asked.
 */
export function createAccess(answers: GroupAnswers, group: string): AccessRule {
  return {
    async decide(email, { renew = false } = {}) {
      if (group === '') return { allowed: false, reason: 'unavailable' }

      let answer = await answers.ask(email, group, { renew })
      switch (answer.status) {
        case 'member':
          return { allowed: true, displayName: answer.displayName }
        case 'not-member':
          return { allowed: false, reason: 'notlisted' }
        /* A group the service does not find is our own misconfiguration. Nobody can say who is in
           it, so it is no reason to tell a person they are not. */
        case 'unknown-group':
          console.error('[auth] the membership service does not know the group of AUTHORIZED_GROUP')
          return { allowed: false, reason: 'unavailable' }
        case 'unavailable':
          return { allowed: false, reason: 'unavailable' }
      }
    },
  }
}
