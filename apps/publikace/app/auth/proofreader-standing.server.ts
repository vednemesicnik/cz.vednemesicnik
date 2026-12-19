import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import { isOnDomain, normalizeEmail } from '../domain/access.ts'

/**
 * Whether an address is a proofreader, for a question another app asks about it (Portál's source
 * call), with no sign-in behind it: `unknown` when the membership service did not answer.
 */
export type ProofreaderStanding = 'proofreader' | 'not-proofreader' | 'unknown'

export type ProofreaderStandingCheck = (email: string) => Promise<ProofreaderStanding>

/**
 * The proofreader half of `decideAccess` (`14f`, `10d`): an address on the domain that is the
 * address in Nastavení › Korektura is a proofreader without asking anything, and otherwise a
 * member of it is. The service answering `unknown-group` is a no, as at sign-in: the address may be
 * one account, which the service cannot tell from a group it does not know.
 *
 * `answers` is the one the editor standing keeps its answers in, so a question about both roles
 * asks the service no more than the sign-in would.
 */
export function createProofreaderStanding(options: {
  answers: GroupAnswers
  /** Without the `@`. Empty makes nobody a proofreader. */
  domain: string
  /** The address in Nastavení › Korektura, `null` while none is set. */
  proofreadersAddress: () => Promise<string | null>
}): ProofreaderStandingCheck {
  return async (address) => {
    let email = normalizeEmail(address)
    if (!isOnDomain(email, options.domain)) return 'not-proofreader'
    let proofreaders = await options.proofreadersAddress()
    if (proofreaders === null) return 'not-proofreader'
    if (normalizeEmail(proofreaders) === email) return 'proofreader'

    let answer = await options.answers.ask(email, normalizeEmail(proofreaders))
    if (answer.status === 'member') return 'proofreader'
    return answer.status === 'unavailable' ? 'unknown' : 'not-proofreader'
  }
}
