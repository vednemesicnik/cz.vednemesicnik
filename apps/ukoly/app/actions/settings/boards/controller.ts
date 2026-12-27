import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import {
  type BoardActionDependencies,
  createAddBoardAction,
  createShowAddBoardAction,
} from './add-board.ts'
import { createAskCloseBoardAction, createCloseBoardAction } from './close-board.ts'
import { createShowEditBoardAction, createUpdateBoardAction } from './edit-board.ts'

/** Settings › _Nástěnky_ (`20a`–`20c`): adding, editing and closing a board, each a dialog. */
export default function createBoardsController(dependencies: BoardActionDependencies) {
  return createController(routes.settings.boards, {
    actions: {
      add: createShowAddBoardAction(dependencies),
      create: createAddBoardAction(dependencies),
      edit: createShowEditBoardAction(dependencies),
      update: createUpdateBoardAction(dependencies),
      askClose: createAskCloseBoardAction(dependencies),
      close: createCloseBoardAction(dependencies),
    },
  })
}
