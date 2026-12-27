import { createController } from 'remix/router'

import type { BoardStore } from '../../data/boards.server.ts'
import type { TaskStore } from '../../data/tasks.server.ts'
import { routes } from '../../routes.ts'
import { createAddTaskAction, createShowAddTaskAction } from './add-task.tsx'
import { createEditTaskAction, createShowEditTaskAction } from './edit-task.tsx'
import { createShowTaskAction } from './show-task.tsx'

export type TaskActionDependencies = { boards: BoardStore; tasks: TaskStore }

/** The tasks of a board: a new one (`15a`), the page of each (`13a`) and its edit (`15c`). */
export default function createTasksController(dependencies: TaskActionDependencies) {
  return createController(routes.tasks, {
    actions: {
      add: createShowAddTaskAction(dependencies),
      create: createAddTaskAction(dependencies),
      edit: createShowEditTaskAction(dependencies),
      show: createShowTaskAction(dependencies),
      update: createEditTaskAction(dependencies),
    },
  })
}
