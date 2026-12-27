import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { notFound, visitBoard } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { findTask } from './find-task.ts'
import { takeRefusal } from './move-refusal.server.ts'
import { TaskPage } from './task-page.tsx'

/** `/boards/{key}/tasks/{number}`: a task, for everybody who may read its board. */
export function createShowTaskAction({ boards, tasks }: TaskActionDependencies) {
  return createAction(routes.tasks.show, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key, number } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response

      let task = await findTask(tasks, visit.board.id, number)
      if (task === null) return notFound()
      return context.render(
        <TaskPage
          board={visit.board}
          boards={visit.boards}
          person={person}
          refusal={takeRefusal(context, task.id) ? {} : undefined}
          standing={visit.standing}
          task={task}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
