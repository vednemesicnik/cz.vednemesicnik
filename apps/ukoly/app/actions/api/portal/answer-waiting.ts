import {
  answerPortalWaiting,
  type PortalAnswer,
  type PortalCard,
} from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createAction } from 'remix/router'

import { askOpenMembership } from '../../../auth/membership.server.ts'
import type { BoardStore } from '../../../data/boards.server.ts'
import type { PeopleStore } from '../../../data/people.server.ts'
import type { TaskStore } from '../../../data/tasks.server.ts'
import { inMyOrder } from '../../../domain/my-tasks.ts'
import { now } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'

export type PortalWaitingDependencies = {
  /** Portál, or nobody while `SOURCE_SECRET_PORTAL` is unset. */
  callers: readonly EnvelopeCaller[]
  groups: { answers: GroupAnswers; boards: Pick<BoardStore, 'list'> }
  /** `APP_ORIGIN`, which the cards' links lead to and Portál checks them against. */
  origin: string
  people: Pick<PeopleStore, 'find'>
  tasks: Pick<TaskStore, 'countOpen' | 'listOfSolver'>
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`architecture.md` § The source API for Portál). A member of an open board's group is told how
 * many tasks they solve, the number beside _Moje úkoly_ in the panel, with the nearest deadline,
 * and how many wait free on their boards, the sum of what the overview shows; anybody else gets an
 * empty list. Whether they ever signed in here makes no difference to the free ones.
 *
 * A board whose group cannot be checked is in neither count. While there is one, a card that would
 * say 0 is left out: Portál would read it as nothing to do, which the app does not know.
 *
 * The call, its refusals and the log are the server kit's (`answerPortalWaiting`); the cards carry
 * counts, a day and a link, never a task's title or a board's name.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { callers, groups, origin, people, tasks } = dependencies
  let myHref = new URL(routes.my.href(), origin).href
  let homeHref = new URL(routes.home.href(), origin).href

  async function answer(email: string): Promise<PortalAnswer> {
    let { boards, isUnsettled } = await askOpenMembership(groups, email)
    if (boards.length === 0) {
      return { cards: [], outcome: isUnsettled ? 'nothing, groups unchecked' : 'nothing, no board' }
    }

    let boardIds = boards.map(({ id }) => id)
    let person = await people.find(email)
    let mine = person === null ? [] : inMyOrder(await tasks.listOfSolver(person.id, boardIds))
    let dueOn = mine[0]?.dueOn ?? null
    let counts = [...(await tasks.countOpen(boardIds)).values()]
    let free = counts.reduce((sum, count) => sum + count.free, 0)

    let cards: PortalCard[] = [
      {
        count: mine.length,
        ...(dueOn === null ? {} : { dueOn: dueOn.toString() }),
        href: myHref,
        kind: 'my-tasks',
      },
      { count: free, href: homeHref, kind: 'free-tasks' },
    ]
    return {
      cards: isUnsettled ? cards.filter(({ count }) => count > 0) : cards,
      outcome: `${mine.length} of theirs, ${free} free${isUnsettled ? ', some groups unchecked' : ''}`,
    }
  }

  return createAction(routes.api.portal.waiting, (context) =>
    answerPortalWaiting(context.request, { answer, callers, now }),
  )
}
