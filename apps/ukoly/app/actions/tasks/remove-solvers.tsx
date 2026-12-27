import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { PeopleStore } from '../../data/people.server.ts'
import type { BoardStanding } from '../../domain/membership.ts'
import { checkRemoval, removableSolvers, type RemovalCheck } from '../../domain/solver-removal.ts'
import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { notFound } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { isAskable, refuseMove, sentVersion, visitTask } from './move-steps.tsx'
import { SOLVER_FIELD } from './public/task-form-fields.ts'
import { NOBODY_CHOSEN, removedMessage, stillInGroup } from './removal-words.ts'
import { TaskPage } from './task-page.tsx'

export type RemoveSolversDependencies = TaskActionDependencies & {
  /**
   * The membership service itself, past the answers kept for the pages: those may be ten minutes
   * old and outlive a failure of the service, and a removal has to be right now.
   */
  checkMembership: MembershipCheck
  people: PeopleStore
}

/** What the service says now of each person about the group, all of them asked at once. */
async function askAbout(
  ids: readonly string[],
  groupEmail: string,
  { checkMembership, people }: RemoveSolversDependencies,
): Promise<Map<string, BoardStanding>> {
  let emails = await people.emailsOf(ids)
  return new Map(
    await Promise.all(
      ids.map(async (id): Promise<[string, BoardStanding]> => {
        let email = emails.get(id)
        if (email === undefined) return [id, 'unavailable']
        return [id, (await checkMembership(email, groupEmail)).status]
      }),
    ),
  )
}

/** The error of the choice, or `null` where the service did not answer about everybody. */
function choiceError(
  check: Extract<RemovalCheck, { ok: false }>,
  offered: readonly { id: string; name: string }[],
): string | null {
  switch (check.reason) {
    case 'members': {
      let members = offered.filter(({ id }) => check.memberIds.includes(id))
      return stillInGroup(
        members.map(({ name }) => name),
        members.length === offered.length,
      )
    }
    case 'nobody':
      return NOBODY_CHOSEN
    case 'unknown':
      return null
  }
}

/**
 * Takes solvers who have left the board's group off a task (`14c`), everybody chosen or nobody.
 * The service is asked only about the task's own solvers, on the version the person saw, and
 * before the transaction, which waits on nothing but the database.
 */
export function createRemoveSolversAction(dependencies: RemoveSolversDependencies) {
  return createAction(routes.tasks.removeSolvers, {
    middleware: [requirePerson()],
    async handler(context) {
      let form = context.get(FormData)
      let person = context.auth.identity
      let visit = await visitTask(context, person, dependencies, { form, text: null })
      if (!visit.ok) return visit.response

      let { address, board, task } = visit
      let version = sentVersion(form, context.url)
      let solverIds = [...new Set(form.getAll(SOLVER_FIELD).map(String))]
      /* A version only grows, so on an older one the store writes nothing and nobody has to be
         asked about: it tells a form sent twice from a task somebody changed first. */
      let isOlder = version < task.version
      if (!isOlder) {
        let offered = removableSolvers(task.solvers, person.id)
        if (
          version !== task.version ||
          !isAskable('remove-solvers', visit) ||
          !solverIds.every((sent) => offered.some(({ id }) => id === sent))
        ) {
          return refuseMove(context, visit, dependencies, null)
        }
        let check = checkRemoval(await askAbout(solverIds, board.board.groupEmail, dependencies))
        if (!check.ok) {
          let refused = { chosenIds: solverIds, error: choiceError(check, offered) }
          return context.render(
            <TaskPage
              board={board.board}
              boards={board.boards}
              person={person}
              question={{ move: 'remove-solvers', refused }}
              standing={board.standing}
              task={task}
            />,
            /* Never a 5xx, though the service failed: the browser's runtime would not draw it. */
            { status: check.reason === 'unknown' ? 409 : 400 },
          )
        }
      }

      let request = { move: 'remove-solvers', solverIds, version } as const
      let result = await dependencies.tasks.move(person.id, task.id, request, now())
      if (!result.ok) {
        return result.reason === 'missing'
          ? notFound()
          : refuseMove(context, visit, dependencies, null)
      }
      let names = isOlder
        ? (task.history[0]?.lostBy ?? [])
        : task.solvers.filter(({ id }) => solverIds.includes(id)).map(({ name }) => name)
      flashToast(context, {
        message: removedMessage(task.number, names, result.isBack),
        tone: 'neutral',
      })
      return redirect(routes.tasks.show.href(address), 303)
    },
  })
}
