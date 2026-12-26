import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { formText } from '@vednemesicnik/server-kit/settings-change.server.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { BoardStore } from '../../../data/boards.server.ts'
import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { addedMessage } from '../board-words.ts'
import { backToSettings, roleLost } from '../change-steps.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { type BoardErrors, type BoardValues, checkBoard, clashErrors } from './board-form.ts'

export type BoardActionDependencies = {
  answers: GroupAnswers
  boards: BoardStore
  /** Without the `@`. */
  domain: string
  renderSettings: RenderSettings
}

/** _Přidat nástěnku_ (`20b`): the empty dialog over Settings. */
export function createShowAddBoardAction({ renderSettings }: BoardActionDependencies) {
  return createAction(routes.settings.boards.add, {
    middleware: [requireAdministrator()],
    handler(context) {
      return renderSettings(context, context.auth.identity, {
        question: {
          board: null,
          errors: {},
          kind: 'board',
          values: { groupEmail: '', key: '', name: '' },
        },
      })
    },
  })
}

/** The dialog's _Přidat nástěnku_: a board, once its name, its key and its group hold. */
export function createAddBoardAction({
  answers,
  boards,
  domain,
  renderSettings,
}: BoardActionDependencies) {
  return createAction(routes.settings.boards.create, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let refuse = (values: BoardValues, errors: BoardErrors) =>
        renderSettings(
          context,
          person,
          { question: { board: null, errors, kind: 'board', values } },
          { status: 400 },
        )

      let sent = {
        groupEmail: formText(context, 'group'),
        key: formText(context, 'key'),
        name: formText(context, 'name'),
      }
      let check = await checkBoard(sent, {
        actor: person.email,
        answers,
        domain,
        others: await boards.list(),
      })
      if (!check.ok) return refuse(check.values, check.errors)

      let { draft } = check
      let result = await boards.add(person, draft, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        if (result.reason === 'closed' || result.reason === 'not-found') return backToSettings()
        return refuse(draft, clashErrors(await boards.list(), draft, result.reason))
      }

      flashToast(context, { message: addedMessage(draft.name), tone: 'neutral' })
      return backToSettings()
    },
  })
}
