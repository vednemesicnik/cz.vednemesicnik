import { createAction } from 'remix/router'
import { CalloutReturned } from '@vednemesicnik/ui/public/callout-returned/component.tsx'

import { checkOutcome } from '../../domain/outcome-text.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { TaskActionDependencies } from './controller.ts'
import { makeMove, sentVersion, visitTask } from './move-steps.tsx'
import { UNSAVED_REASON, UNSAVED_RESULT } from './move-words.ts'
import { OUTCOME_FIELD } from './public/task-form-fields.ts'
import { TaskPage } from './task-page.tsx'

/**
 * _Hotovo_ with the result (`14a`) and _Zrušit úkol_ with the reason (`14b`), neither of which has
 * to be written. One too long comes back in its dialog; one the task did not take is handed back.
 */
export function createEndTaskAction(
  name: 'cancel' | 'finish',
  dependencies: TaskActionDependencies,
) {
  return createAction(routes.tasks[name], {
    middleware: [requirePerson()],
    async handler(context) {
      let form = context.get(FormData)
      let text = String(form.get(OUTCOME_FIELD) ?? '')
      let written =
        text.trim() === '' ? null : (
          <CalloutReturned label={name === 'finish' ? UNSAVED_RESULT : UNSAVED_REASON}>
            {text.trim()}
          </CalloutReturned>
        )
      let person = context.auth.identity
      let visit = await visitTask(context, person, dependencies, { form, text: written })
      if (!visit.ok) return visit.response

      let version = sentVersion(form, context.url)
      let check = checkOutcome(text)
      if (!check.ok) {
        return context.render(
          <TaskPage
            board={visit.board.board}
            boards={visit.board.boards}
            person={person}
            question={{ move: name, refused: { text, version } }}
            standing={visit.board.standing}
            task={visit.task}
          />,
          { status: 400 },
        )
      }
      let request =
        name === 'finish'
          ? { move: name, result: check.text, version }
          : { move: name, reason: check.text, version }
      return makeMove(context, visit, dependencies, request, written)
    },
  })
}
