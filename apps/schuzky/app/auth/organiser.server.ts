import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { OrganiserGroupStore } from '../data/organiser-groups.server.ts'

/**
 * Whether a signed-in user may create meetings: a member of any organiser group listed in
 * Settings (`16a`), asked of `SCRIPT__Auth__Group_Membership`.
 *
 * The answers are the server kit's, kept in the process by address and group and asked again ahead
 * of their end (`security.md` § Domain users). The session keeps none of its own, which would be
 * trusted on top of theirs. A "don't know" counts as no: nobody creates a meeting on a guess.
 */

export type Organising = {
  /** The membership service's answers, kept in the process. */
  answers: GroupAnswers
  groups: OrganiserGroupStore
}

/**
 * Whether `email` is in any listed group, every group asked at once. The first yes decides, so a
 * group the service cannot answer for never holds up the member of another.
 *
 * @param options.renew Asks the service even while an answer is kept: Settings promises that a
 *   sign-in checks the membership.
 */
export async function askOrganiser(
  organising: Organising,
  email: string,
  options: { renew?: boolean } = {},
): Promise<boolean> {
  let groups = await organising.groups.list()
  let memberships = groups.map(async (group) => {
    let answer = await organising.answers.ask(email, group.email, options)
    if (answer.status !== 'member') throw new Error('Not a member of this group.')
  })
  return Promise.any(memberships).then(
    () => true,
    () => false,
  )
}

const OrganisingKey = createContextKey<Organising>()

/** Puts the service's answers and the groups where `canOrganise()` reads them. */
export function provideOrganising(organising: Organising): Middleware {
  return (context, next) => {
    context.set(OrganisingKey, organising)
    return next()
  }
}

/** Whether the signed-in user may create meetings; nobody signed in may not. */
export async function canOrganise(context: Pick<RequestContext, 'get'>): Promise<boolean> {
  let state = context.get(Auth)
  let organising = context.get(OrganisingKey)
  if (state?.ok !== true || organising === undefined) return false
  let { email } = state.identity as { email: string }
  return askOrganiser(organising, email)
}
