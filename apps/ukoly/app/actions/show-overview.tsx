import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { membership, myTasks } from '../auth/membership.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { boardsOfMyTasks } from '../domain/my-tasks.ts'
import { now } from '../domain/time.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { OverviewPage } from './overview-page.tsx'

/** `/`, the overview (`10d`): what the signed-in person works on, and their boards. */
export function createShowOverviewAction({
  domain,
  tasks,
}: {
  /** Without the `@`. */
  domain: string
  tasks: TaskStore
}) {
  return createAction(routes.home, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let asked = await membership(context, person)
      let openIds = boardsOfMyTasks(asked.boards).map(({ id }) => id)
      return context.render(
        <OverviewPage
          at={now()}
          counts={await tasks.countOpen(openIds)}
          domain={domain}
          membership={asked}
          person={person}
          tasks={myTasks(context)}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
