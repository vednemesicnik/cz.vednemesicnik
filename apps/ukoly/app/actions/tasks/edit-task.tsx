import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Task } from '../../data/tasks.server.ts'
import { checkTask, readTaskInput, type TaskInput } from '../../domain/public/task-form.ts'
import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { notFound, visitBoard } from '../board-visit.tsx'
import type { TaskActionDependencies } from './controller.ts'
import { EditTaskPage, type EditTaskPageProps } from './edit-task-page.tsx'
import { findTask } from './find-task.ts'
import { readLinkChange } from './link-change.ts'
import { VERSION_FIELD } from './public/task-form-fields.ts'
import { TaskPage } from './task-page.tsx'
import { savedMessage } from './task-words.ts'
import { UnsavedTask } from './unsaved-task.tsx'

/** A task as its form has it. */
function inputOf({ description, dueOn, links, title }: Task): TaskInput {
  return {
    description: description ?? '',
    dueOn: dueOn?.toString() ?? '',
    links: links.map(({ label, url }) => ({ label: label ?? '', url })),
    title,
  }
}

/**
 * _Upravit úkol_ (`15c`), for a member of the board. A cancelled task and a closed board take no
 * edit, so there the address leads to the task, whose page says why.
 */
export function createShowEditTaskAction({ boards, tasks }: TaskActionDependencies) {
  return createAction(routes.tasks.edit, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key, number } = context.params
      let visit = await visitBoard(context, person, { boards, key, needs: 'member' })
      if (!visit.ok) return visit.response
      let task = await findTask(tasks, visit.board.id, number)
      if (task === null) return notFound()
      if (visit.board.closedAt !== null || task.state === 'cancelled') {
        return redirect(routes.tasks.show.href({ key, number }))
      }
      return context.render(
        <EditTaskPage
          board={visit.board}
          boards={visit.boards}
          errors={[]}
          focus={null}
          person={person}
          task={task}
          unsaved={null}
          values={inputOf(task)}
          version={task.version}
        />,
      )
    },
  })
}

/**
 * _Uložit změny_, on the version the form was drawn with. A task somebody changed first comes back
 * as it is now, with what this person wrote beside it to copy; where it can be edited no more, on
 * its own page (`13g`).
 */
export function createEditTaskAction({ boards, tasks }: TaskActionDependencies) {
  return createAction(routes.tasks.update, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { key, number } = context.params
      let form = context.get(FormData)
      let values = readTaskInput(form)
      let unsaved = { form, text: <UnsavedTask values={values} /> }
      let visit = await visitBoard(context, person, { boards, key, needs: 'member', unsaved })
      if (!visit.ok) return visit.response
      let { board } = visit
      let task = await findTask(tasks, board.id, number)
      if (task === null) return notFound()

      let version = Number(form.get(VERSION_FIELD)) || 0
      let draw = (changes: Partial<EditTaskPageProps>, status: number) =>
        context.render(
          <EditTaskPage
            board={board}
            boards={visit.boards}
            errors={[]}
            focus={null}
            person={person}
            task={task}
            unsaved={null}
            values={values}
            version={version}
            {...changes}
          />,
          { status },
        )

      let change = readLinkChange(form, values)
      if (change !== null) return draw(change, 200)

      let check = checkTask(values)
      if (!check.ok) return draw({ errors: check.errors }, 400)

      let edited = await tasks.edit(person.id, task.id, version, check.content, now())
      if (edited.ok) {
        if (edited.isChanged) {
          flashToast(context, { message: savedMessage(task.number), tone: 'neutral' })
        }
        return redirect(routes.tasks.show.href({ key, number }), 303)
      }
      if (edited.reason === 'closed') {
        return draw({ board: (await boards.findByKey(key)) ?? board }, 409)
      }

      let current = await tasks.find(board.id, task.number)
      if (current === null) return notFound()
      if (current.state !== 'cancelled') {
        return draw(
          {
            task: current,
            unsaved: values,
            values: inputOf(current),
            version: current.version,
          },
          409,
        )
      }
      return context.render(
        <TaskPage
          board={board}
          boards={visit.boards}
          person={person}
          standing={visit.standing}
          task={current}
          refusal={{ unsaved: <UnsavedTask values={values} /> }}
        />,
        { status: 409 },
      )
    },
  })
}
