import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'

import type { SectionStore } from '../data/sections.server.ts'
import { type Membership, membershipOf } from '../domain/membership.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

/** What the membership of a person is asked with. */
export type Groups = {
  answers: GroupAnswers
  sections: SectionStore
}

/**
 * Asks the service about every section's group at once, kept answers first, and reads the
 * membership off them.
 *
 * @param options.retry _Zkusit znovu_ (`10c`): a kept "don't know" old enough is asked again.
 */
export async function askMembership(
  groups: Groups,
  email: string,
  options: { retry?: boolean } = {},
): Promise<Membership> {
  let sections = await groups.sections.list()
  let answers = await Promise.all(
    sections.map((section) => groups.answers.ask(email, section.groupEmail, options)),
  )
  return membershipOf(sections, answers)
}

/**
 * Starts asking at sign-in, so the first page finds the answers kept, without the sign-in waiting
 * on the service: nobody is held at the door by it (product decision 15).
 */
export function startAsking(groups: Groups, email: string): void {
  askMembership(groups, email).catch((error: unknown) => {
    console.error('[auth] could not ask about the groups at sign-in', error)
  })
}

const GroupsKey = createContextKey<Groups>()

/** Puts the service's answers and the sections where `membership()` reads them. */
export function provideGroups(groups: Groups): Middleware {
  return (context, next) => {
    context.set(GroupsKey, groups)
    return next()
  }
}

/**
 * The signed-in person's membership; nobody signed in has none, as if every answer were _no_.
 *
 * @param options.retry As `askMembership`.
 */
export async function membership(
  context: Pick<RequestContext, 'get'>,
  options: { retry?: boolean } = {},
): Promise<Membership> {
  let state = context.get(Auth)
  let groups = context.get(GroupsKey)
  if (state?.ok !== true || groups === undefined) {
    return { isUnsettled: false, keepsContent: false, sections: [] }
  }
  let { email } = state.identity as { email: string }
  return askMembership(groups, email, options)
}
