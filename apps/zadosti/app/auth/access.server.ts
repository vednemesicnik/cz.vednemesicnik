import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import { normalizeEmail } from '../domain/email.ts'
import type { RequestKind } from '../domain/request-kinds.ts'

/**
 * Who sees and decides which kind of request: the one rule every page, action and API of Žádosti
 * reads (security § Who sees what). A kind is decided by the members of its Google group, and the
 * account requests by the administrator `ADMIN_EMAIL` names too. The membership script answers
 * whether somebody is in a group; a group it does not know (`unknown-group`) is a no, and only a
 * script that did not answer (`unavailable`) leaves a kind unknown, which shows nothing of it.
 */

/** Whether a person decides one kind: yes, no, or not known now. */
export type KindStanding = 'decides' | 'not' | 'unknown'

export type Access = {
  /** The address `ADMIN_EMAIL` names, who changes Settings. */
  isAdministrator: boolean
  /** Every kind's standing, by the kind's ID. */
  kinds: ReadonlyMap<string, KindStanding>
}

/** Whether a sign-in lets a person in, or why not. */
export type SignInStanding = 'allowed' | 'not-admin' | 'unavailable'

export type AccessRule = {
  /**
   * A person's access now. The answers are kept 10 minutes for a yes or a no and 1 minute for an
   * unknown (`createGroupAnswers`).
   *
   * @param options.retry Asks again about a group whose answer was unknown (_Zkusit znovu_).
   */
  accessOf(email: string, options?: { retry?: boolean }): Promise<Access>
}

export function createAccess(options: {
  /** `ADMIN_EMAIL`, normalized; empty lists nobody. */
  administratorEmail: string
  answers: GroupAnswers
  /** Every kind's group as Settings set it. */
  groups: () => Promise<ReadonlyMap<string, string>>
  kinds: readonly RequestKind[]
}): AccessRule {
  let { administratorEmail, answers, groups, kinds } = options

  async function standingIn(
    email: string,
    group: string | undefined,
    retry: boolean,
  ): Promise<KindStanding> {
    if (group === undefined) return 'not'
    let answer = await answers.ask(email, group, { retry })
    if (answer.status === 'member') return 'decides'
    if (answer.status === 'unavailable') return 'unknown'
    return 'not'
  }

  return {
    async accessOf(email, { retry = false } = {}) {
      let address = normalizeEmail(email)
      let isAdministrator = administratorEmail !== '' && address === administratorEmail
      let set = await groups()
      let standings = await Promise.all(
        kinds.map(async (kind): Promise<[string, KindStanding]> => {
          if (isAdministrator && kind.isDecidedByAdministrator) return [kind.id, 'decides']
          return [kind.id, await standingIn(address, set.get(kind.id), retry)]
        }),
      )
      return { isAdministrator, kinds: new Map(standings) }
    },
  }
}

/** The kinds a person decides, in the order of `kinds`. */
export function decidedKinds(access: Access, kinds: readonly RequestKind[]): RequestKind[] {
  return kinds.filter((kind) => access.kinds.get(kind.id) === 'decides')
}

/** Whether a kind's standing is not known now, so the page says so (`20y`). */
export function isUnsure(access: Access): boolean {
  return [...access.kinds.values()].includes('unknown')
}

/**
 * Whether a person may sign in or stay signed in: the administrator always, else whoever decides
 * a kind. Somebody who decides none, and of whom some kind is not known, is told to try later;
 * somebody of whom every kind is a no is refused.
 */
export function signInStanding(access: Access): SignInStanding {
  if (access.isAdministrator || [...access.kinds.values()].includes('decides')) return 'allowed'
  return isUnsure(access) ? 'unavailable' : 'not-admin'
}
