import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { closedMessage } from '../board-words.ts'
import { backToSettings, roleLost } from '../change-steps.ts'
import type { BoardActionDependencies } from './add-board.ts'

/** _Zavřít_ (`20c`): the question over Settings; a board closed already only leads back. */
export function createAskCloseBoardAction({ boards, renderSettings }: BoardActionDependencies) {
  return createAction(routes.settings.boards.askClose, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let board = await boards.findByKey(context.params.key)
      if (board === null || board.closedAt !== null) return backToSettings()
      return renderSettings(context, context.auth.identity, {
        question: { board, kind: 'board-closing' },
      })
    },
  })
}

/** The question's _Zavřít nástěnku_: the board is only read from now on, for good. */
export function createCloseBoardAction({ boards }: BoardActionDependencies) {
  return createAction(routes.settings.boards.close, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let board = await boards.findByKey(context.params.key)
      if (board === null) return backToSettings()

      let result = await boards.close(context.auth.identity.email, board.key, now())
      if (!result.ok) return result.reason === 'not-admin' ? roleLost(context) : backToSettings()

      flashToast(context, { message: closedMessage(board.name), tone: 'neutral' })
      return backToSettings()
    },
  })
}
