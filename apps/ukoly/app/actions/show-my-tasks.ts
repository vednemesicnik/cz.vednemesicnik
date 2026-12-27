import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { membership } from '../auth/membership.server.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { renderMyTasks } from './render-my-tasks.tsx'

/** `/my`, _Moje úkoly_ (`16a`). */
export function createShowMyTasksAction({ domain }: { domain: string }) {
  return createAction(routes.my, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { boards, isUnsettled } = await membership(context, person)
      return renderMyTasks(context, {
        boards,
        domain,
        isUnsettled,
        person,
        toast: takeToast(context),
      })
    },
  })
}
