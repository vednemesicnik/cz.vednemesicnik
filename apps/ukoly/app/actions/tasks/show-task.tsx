import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { notFound, visitBoard } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { TaskPage } from './task-page.tsx'

/** The number an address names a task by, or `null` for what no task can have. */
function taskNumber(value: string): number | null {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null
}

/** `/boards/{key}/tasks/{number}`: a task, for everybody who may read its board. */
export function createShowTaskAction({ boards, tasks }: TaskActionDependencies) {
  return createAction(routes.tasks.show, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key, number } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'reader' })
      if (!visit.ok) return visit.response

      let named = taskNumber(number)
      let task = named === null ? null : await tasks.find(visit.board.id, named)
      if (task === null) return notFound()
      return context.render(
        <TaskPage
          board={visit.board}
          boards={visit.boards}
          person={person}
          standing={visit.standing}
          task={task}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
