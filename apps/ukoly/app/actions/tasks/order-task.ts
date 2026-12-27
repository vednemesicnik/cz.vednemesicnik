import { createAction } from 'remix/router'
import { backToOrder, moveOf } from '@vednemesicnik/server-kit/order.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { askedOrder, orderSearch } from '../../domain/column-order.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { notFound } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { visitTask } from './move-steps.tsx'
import { taskAnchor } from './task-anchor.ts'
import { NOT_CHANGED } from './task-words.ts'

/**
 * One move in the order mode of a column (`12a`), by a button or a drag, from the order the person
 * saw: when somebody changed it first, nothing moves and the mode shows the order as it is now.
 * Either way the page comes back to the mode, which the board leaves out once the column has nothing
 * to order.
 */
export function createOrderTaskAction(dependencies: TaskActionDependencies) {
  return createAction(routes.tasks.order, {
    middleware: [requirePerson()],
    async handler(context) {
      let form = context.get(FormData)
      let visit = await visitTask(context, context.auth.identity, dependencies, {
        form,
        text: null,
      })
      if (!visit.ok) return visit.response
      let { address, task } = visit

      let move = moveOf(context)
      let column = askedOrder(context.url.searchParams)
      if (move === null || column === null) return new Response('Bad Request', { status: 400 })

      let result = await dependencies.tasks.order(task.id, column, move.seen, move.to)
      if (!result.ok) {
        if (result.reason === 'missing') return notFound()
        flashToast(context, { message: NOT_CHANGED, tone: 'error' })
      }
      return backToOrder(context, {
        anchor: taskAnchor(task.number),
        href: routes.board.href({ key: address.key }) + orderSearch(column),
        id: task.id,
        isRefused: !result.ok,
        move,
      })
    },
  })
}
