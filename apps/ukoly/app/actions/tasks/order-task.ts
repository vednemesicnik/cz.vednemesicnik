import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { backToOrder, moveOf } from '@vednemesicnik/server-kit/order.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { askedOrder, orderSearch } from '../../domain/column-order.ts'
import { isDragged, stepOrigin } from '../../domain/step-return.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashMovedTask } from '../moved-task.server.ts'
import type { TaskActionDependencies } from './controller.ts'
import { answerGone } from './gone-task.server.ts'
import { refuseDrag, stepList, visitTask } from './move-steps.tsx'
import { originHref } from './origin-href.ts'
import { taskAnchor } from './task-anchor.ts'
import { NOT_CHANGED } from './task-words.ts'

/**
 * One move within a column, in its order mode (`12a`) by a button or a drag, or on the board by its
 * card (`12b`), from the order the person saw: when somebody changed it first, nothing moves and the
 * page shows the order as it is now. Either way it comes back to where the move was made, and the
 * board leaves the mode out once the column has nothing to order.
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
      let { address, board, person, task } = visit

      let move = moveOf(context)
      let column = askedOrder(context.url.searchParams)
      if (move === null || column === null) return new Response('Bad Request', { status: 400 })

      let result = await dependencies.tasks.order(task.id, column, move.seen, move.to)
      if (!result.ok && result.reason === 'missing') {
        let list = stepList(context.url, person, board.board)
        return answerGone(context, dependencies.tasks, board.board.id, address.number, list)
      }
      let origin = stepOrigin(context.url.searchParams, context.auth.identity.id)
      if (isDragged(origin)) {
        let boardHref = originHref(origin, address.key, context.auth.identity.id)
        if (!result.ok) return refuseDrag(context, boardHref)
        flashMovedTask(context, task.id)
        return redirect(boardHref, 303)
      }
      if (!result.ok) {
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
