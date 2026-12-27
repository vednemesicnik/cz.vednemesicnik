import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { Board, BoardStore } from '../data/boards.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { type Membership, membershipOf } from '../domain/membership.ts'
import { boardsOfMyTasks, inMyOrder, type MyTask } from '../domain/my-tasks.ts'

/** What the membership of a person is asked with. */
export type Groups = {
  answers: GroupAnswers
  boards: BoardStore
}

/** Asks the service about the group of each of these boards at once; kept answers first. */
async function askAbout(
  boards: readonly Board[],
  answers: GroupAnswers,
  email: string,
  options: { retry?: boolean } = {},
): Promise<Membership> {
  return membershipOf(
    boards,
    await Promise.all(boards.map((board) => answers.ask(email, board.groupEmail, options))),
  )
}

/**
 * Asks the service about every board's group, the closed boards' too, since their members still
 * read them.
 *
 * @param options.retry _Zkusit znovu_ (`10c`): a kept "don't know" old enough is asked again.
 */
export async function askMembership(
  { answers, boards }: Groups,
  email: string,
  options: { retry?: boolean } = {},
): Promise<Membership> {
  return askAbout(await boards.list(), answers, email, options)
}

/**
 * Asks the service about the open boards' groups alone, for counts no closed board has a part in:
 * a closed board whose group cannot be checked then leaves them certain.
 */
export async function askOpenMembership(
  { answers, boards }: { answers: GroupAnswers; boards: Pick<BoardStore, 'list'> },
  email: string,
): Promise<Membership> {
  return askAbout(boardsOfMyTasks(await boards.list()), answers, email)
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

const GroupsKey = createContextKey<Groups & { tasks: TaskStore }>()
const MyTasksKey = createContextKey<readonly MyTask[]>()

/** Puts the service's answers, the boards and their tasks where `membership()` reads them. */
export function provideGroups(groups: Groups & { tasks: TaskStore }): Middleware {
  return (context, next) => {
    context.set(GroupsKey, groups)
    return next()
  }
}

/**
 * The membership of the person a page is for, and their tasks with it (`myTasks()`), since the panel
 * of every page of the signed-in lists the boards and counts the tasks; `?retry=1` in the address
 * asks past a kept "don't know".
 */
export async function membership(
  context: Pick<RequestContext, 'get' | 'set' | 'url'>,
  person: { email: string; id: string },
): Promise<Membership> {
  let groups = context.get(GroupsKey)
  if (groups === undefined) throw new Error('membership() runs behind provideGroups().')
  let asked = await askMembership(groups, person.email, {
    retry: context.url.searchParams.get(RETRY_PARAMETER) === '1',
  })
  let boardIds = boardsOfMyTasks(asked.boards).map(({ id }) => id)
  context.set(MyTasksKey, inMyOrder(await groups.tasks.listOfSolver(person.id, boardIds)))
  return asked
}

/**
 * The person's tasks in the order of _Moje úkoly_ (`16a`), as `membership()` read them for this
 * request: the list and the panel's count are one reading.
 */
export function myTasks(context: Pick<RequestContext, 'get'>): readonly MyTask[] {
  let tasks = context.get(MyTasksKey)
  if (tasks === undefined) throw new Error('myTasks() runs after membership().')
  return tasks
}

const RETRY_PARAMETER = 'retry'

/** The same address, its query too, asked again past what is kept (_Zkusit znovu_, `10c`). */
export function retryHref({ pathname, searchParams }: URL): string {
  let search = new URLSearchParams(searchParams)
  search.set(RETRY_PARAMETER, '1')
  return `${pathname}?${search}`
}
