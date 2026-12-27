import { createController } from 'remix/router'

import type { BoardStore } from '../../data/boards.server.ts'
import type { TaskStore } from '../../data/tasks.server.ts'
import { routes } from '../../routes.ts'
import { createAddTaskAction, createShowAddTaskAction } from './add-task.tsx'
import { createAskMoveAction } from './ask-move.tsx'
import { createAskDeleteTaskAction, createDeleteTaskAction } from './delete-task.tsx'
import { createEditTaskAction, createShowEditTaskAction } from './edit-task.tsx'
import { createEndTaskAction } from './end-task.tsx'
import { createMoveTaskAction } from './move-task.ts'
import { createOrderTaskAction } from './order-task.ts'
import { createRemoveSolversAction, type RemoveSolversDependencies } from './remove-solvers.tsx'
import { createShowTaskAction } from './show-task.tsx'

export type TaskActionDependencies = {
  boards: BoardStore
  /** Without the `@`. */
  domain: string
  tasks: TaskStore
}

/** The tasks of a board: a new one (`15a`), the page of each (`13a`), its edit (`15c`), its moves and its deletion. */
export default function createTasksController(dependencies: RemoveSolversDependencies) {
  return createController(routes.tasks, {
    actions: {
      add: createShowAddTaskAction(dependencies),
      create: createAddTaskAction(dependencies),
      edit: createShowEditTaskAction(dependencies),
      show: createShowTaskAction(dependencies),
      update: createEditTaskAction(dependencies),
      take: createMoveTaskAction('take', dependencies),
      letGo: createMoveTaskAction('letGo', dependencies),
      ready: createMoveTaskAction('ready', dependencies),
      start: createMoveTaskAction('start', dependencies),
      stop: createMoveTaskAction('stop', dependencies),
      reopen: createMoveTaskAction('reopen', dependencies),
      restore: createMoveTaskAction('restore', dependencies),
      askFinish: createAskMoveAction('askFinish', dependencies),
      finish: createEndTaskAction('finish', dependencies),
      askCancel: createAskMoveAction('askCancel', dependencies),
      cancel: createEndTaskAction('cancel', dependencies),
      askRemoveSolvers: createAskMoveAction('askRemoveSolvers', dependencies),
      removeSolvers: createRemoveSolversAction(dependencies),
      askBacklog: createAskMoveAction('askBacklog', dependencies),
      backlog: createMoveTaskAction('backlog', dependencies),
      order: createOrderTaskAction(dependencies),
      askDelete: createAskDeleteTaskAction(dependencies),
      delete: createDeleteTaskAction(dependencies),
    },
  })
}
