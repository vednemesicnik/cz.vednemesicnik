import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { BoardStore } from '../data/boards.server.ts'
import { type Membership, membershipOf } from '../domain/membership.ts'

/** What the membership of a person is asked with. */
export type Groups = {
  answers: GroupAnswers
  boards: BoardStore
}

/**
 * Asks the service about every board's group at once, the closed boards' too, since their members
 * still read them; kept answers first.
 *
 * @param options.retry _Zkusit znovu_ (`10c`): a kept "don't know" old enough is asked again.
 */
export async function askMembership(
  groups: Groups,
  email: string,
  options: { retry?: boolean } = {},
): Promise<Membership> {
  let boards = await groups.boards.list()
  let answers = await Promise.all(
    boards.map((board) => groups.answers.ask(email, board.groupEmail, options)),
  )
  return membershipOf(boards, answers)
}

/**
 * Starts asking at sign-in, so the first page finds the answers kept, without the sign-in waiting
 * on the service: nobody is held at the door by it.
 */
export function startAsking(groups: Groups, email: string): void {
  askMembership(groups, email).catch((error: unknown) => {
    console.error('[auth] could not ask about the groups at sign-in', error)
  })
}

const GroupsKey = createContextKey<Groups>()

/** Puts the service's answers and the boards where `membership()` reads them. */
export function provideGroups(groups: Groups): Middleware {
  return (context, next) => {
    context.set(GroupsKey, groups)
    return next()
  }
}

/**
 * The membership of the person a page is for. Every page of the signed-in asks, since the panel
 * lists their boards; `?retry=1` in the address asks past a kept "don't know".
 */
export function membership(
  context: Pick<RequestContext, 'get' | 'url'>,
  person: { email: string },
): Promise<Membership> {
  let groups = context.get(GroupsKey)
  if (groups === undefined) throw new Error('membership() runs behind provideGroups().')
  return askMembership(groups, person.email, {
    retry: context.url.searchParams.get(RETRY_PARAMETER) === '1',
  })
}

const RETRY_PARAMETER = 'retry'

/** The same address, its query too, asked again past what is kept (_Zkusit znovu_, `10c`). */
export function retryHref({ pathname, searchParams }: URL): string {
  let search = new URLSearchParams(searchParams)
  search.set(RETRY_PARAMETER, '1')
  return `${pathname}?${search}`
}
