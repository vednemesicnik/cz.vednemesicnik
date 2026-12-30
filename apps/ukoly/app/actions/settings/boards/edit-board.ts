import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { formText } from '@vednemesicnik/server-kit/settings-change.server.ts'

import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { savedMessage } from '../board-words.ts'
import { backToSettings, roleLost } from '../change-steps.ts'
import type { BoardActionDependencies } from './add-board.ts'
import { type BoardErrors, type BoardValues, checkBoard, clashErrors } from './board-form.ts'

/**
 * _Upravit_ (`20c`): the board's dialog over Settings, filled in as it stands. A closed board has
 * no _Upravit_, so its address only leads back, as an unknown one's.
 */
export function createShowEditBoardAction({ boards, renderSettings }: BoardActionDependencies) {
  return createAction(routes.settings.boards.edit, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let board = await boards.findByKey(context.params.key)
      if (board === null || board.closedAt !== null) return backToSettings()

      let { groupEmail, key, name } = board
      return renderSettings(context, context.auth.identity, {
        question: { board, errors: {}, kind: 'board', values: { groupEmail, key, name } },
      })
    },
  })
}

/** The dialog's _Uložit_: the name and the group; the key stays whatever the form carries. */
export function createUpdateBoardAction({
  answers,
  boards,
  domain,
  renderSettings,
}: BoardActionDependencies) {
  return createAction(routes.settings.boards.update, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let listed = await boards.list()
      let board = listed.find((candidate) => candidate.key === key)
      if (board === undefined || board.closedAt !== null) return backToSettings()

      let refuse = (values: BoardValues, errors: BoardErrors) =>
        renderSettings(
          context,
          person,
          { question: { board, errors, kind: 'board', values } },
          { status: 400 },
        )

      let sent = { groupEmail: formText(context, 'group'), key, name: formText(context, 'name') }
      let check = await checkBoard(sent, {
        actor: person.email,
        answers,
        domain,
        editedKey: key,
        others: listed.filter((candidate) => candidate.key !== key),
      })
      if (!check.ok) return refuse(check.values, check.errors)

      let { draft } = check
      let result = await boards.edit(person.email, key, draft, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        if (result.reason === 'closed' || result.reason === 'not-found') return backToSettings()
        let others = (await boards.list()).filter((candidate) => candidate.key !== key)
        return refuse(draft, clashErrors(others, draft, result.reason))
      }

      flashToast(context, { message: savedMessage(draft.name), tone: 'neutral' })
      return backToSettings()
    },
  })
}
