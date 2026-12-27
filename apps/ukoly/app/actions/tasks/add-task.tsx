import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'
import { isFormKey, newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { checkTask, readTaskInput, type TaskInput } from '../../domain/public/task-form.ts'
import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { notFound, visitBoard } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { NewTaskPage, type NewTaskPageProps } from './new-task-page.tsx'
import { readLinkChange } from './link-change.ts'
import { DESTINATION_FIELD, type Destination, FORM_KEY_FIELD } from './public/task-form-fields.ts'
import { addedMessage } from './task-words.ts'
import { UnsavedTask } from './unsaved-task.tsx'

const EMPTY: TaskInput = { description: '', dueOn: '', links: [], title: '' }

/** _Nový úkol_ (`15a`), for a member of an open board. */
export function createShowAddTaskAction({ boards }: TaskActionDependencies) {
  return createAction(routes.tasks.add, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'member' })
      if (!visit.ok) return visit.response
      if (visit.board.closedAt !== null) return notFound()
      return context.render(
        <NewTaskPage
          board={visit.board}
          boards={visit.boards}
          destination="backlog"
          errors={[]}
          focus={null}
          formKey={newKey()}
          person={person}
          values={EMPTY}
        />,
      )
    },
  })
}

/**
 * _Přidat úkol_: the task, once it holds, and its page. A refused form comes back as it was sent;
 * so it does from a board closed meanwhile, for the person to copy what they wrote.
 */
export function createAddTaskAction({ boards, tasks }: TaskActionDependencies) {
  return createAction(routes.tasks.create, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key } = context.params
      let form = context.get(FormData)
      let values = readTaskInput(form)
      let unsaved = { form, text: <UnsavedTask values={values} /> }
      let visit = await visitBoard(context, person, { boards, key, needs: 'member', unsaved })
      if (!visit.ok) return visit.response

      let { board } = visit
      let destination: Destination = form.get(DESTINATION_FIELD) === 'ready' ? 'ready' : 'backlog'
      let sentKey = form.get(FORM_KEY_FIELD)
      let formKey = isFormKey(sentKey) ? sentKey : newKey()
      let draw = (
        changes: Partial<Pick<NewTaskPageProps, 'board' | 'errors' | 'focus' | 'values'>>,
        status: number,
      ) =>
        context.render(
          <NewTaskPage
            board={board}
            boards={visit.boards}
            destination={destination}
            errors={[]}
            focus={null}
            formKey={formKey}
            person={person}
            values={values}
            {...changes}
          />,
          { status },
        )

      let change = readLinkChange(form, values)
      if (change !== null) return draw(change, 200)

      let check = checkTask(values)
      if (!check.ok) return draw({ errors: check.errors }, 400)

      let isReady = destination === 'ready'
      let added = await tasks.add(
        person.id,
        board.id,
        { ...check.content, formKey, isReady },
        now(),
      )
      if (!added.ok) return draw({ board: (await boards.findByKey(key)) ?? board }, 409)

      flashToast(context, { message: addedMessage(added.number, isReady), tone: 'neutral' })
      return redirect(routes.tasks.show.href({ key, number: String(added.number) }), 303)
    },
  })
}
