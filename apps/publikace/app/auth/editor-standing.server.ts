import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { AccessDirectory } from '../data/access.server.ts'
import { isOnDomain, normalizeEmail } from '../domain/access.ts'
import { AUTHORIZATION_TTL_MS, UNSETTLED_RETRY_MS } from './session.server.ts'

/**
 * Whether an address is an editor-in-chief, for a question another app asks about it (Portál's
 * source call), with no sign-in and no Google profile behind it: `unknown` when the membership
 * service did not answer.
 */
export type EditorStanding = 'editor' | 'not-editor' | 'unknown'

export type EditorStandingCheck = (email: string) => Promise<EditorStanding>

/* The most addresses whose answer is kept: far more people than the domain has, so a caller
   asking about made-up addresses cannot grow the process without end. */
const MAX_KEPT = 1000

/**
 * The editor half of `decideAccess` (`14a`): an address on the domain named in Přístup is an
 * editor-in-chief without asking anything, and otherwise a member of any listed group is, asked
 * of the membership service for every group at once. A group the service does not know is a "no"
 * here, while a sign-in refuses it as a "don't know": nothing is let in on either.
 *
 * An answer from the groups is kept in the process as Publikace trusts one at sign-in, ten minutes,
 * and a "don't know" for one, so the service is asked no more often for the question than for the
 * person's own requests; concurrent questions about one address share one ask.
 *
 * @param options.now Epoch milliseconds; the suite's clock.
 */
export function createEditorStanding(options: {
  checkMembership: MembershipCheck
  directory: AccessDirectory
  /** Without the `@`. Empty makes nobody an editor-in-chief. */
  domain: string
  now?: () => number
}): EditorStandingCheck {
  let now = options.now ?? Date.now
  let kept = new Map<string, { standing: EditorStanding; until: number }>()
  let asking = new Map<string, Promise<EditorStanding>>()

  function keep(email: string, standing: EditorStanding): void {
    let at = now()
    for (let [address, answer] of kept) {
      if (answer.until <= at) kept.delete(address)
    }
    /* A map iterates in the order of insertion, so the first key is the oldest. */
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value as string)
    let span = standing === 'unknown' ? UNSETTLED_RETRY_MS : AUTHORIZATION_TTL_MS
    kept.set(email, { standing, until: at + span })
  }

  async function askGroups(email: string): Promise<EditorStanding> {
    let groups = await options.directory.listGroups()
    let answers = await Promise.all(
      groups.map((group) => options.checkMembership(email, group.email)),
    )
    if (answers.some((answer) => answer.status === 'member')) return 'editor'
    return answers.some((answer) => answer.status === 'unavailable') ? 'unknown' : 'not-editor'
  }

  return async (address) => {
    let email = normalizeEmail(address)
    if (!isOnDomain(email, options.domain)) return 'not-editor'
    if ((await options.directory.findAccount(email)) !== null) return 'editor'

    let answer = kept.get(email)
    if (answer !== undefined && answer.until > now()) return answer.standing
    let pending = asking.get(email)
    if (pending !== undefined) return pending

    let ask = askGroups(email)
      .then((standing) => {
        keep(email, standing)
        return standing
      })
      .finally(() => asking.delete(email))
    asking.set(email, ask)
    return ask
  }
}
