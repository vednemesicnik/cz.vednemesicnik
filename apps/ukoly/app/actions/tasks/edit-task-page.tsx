import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { Board } from '../../data/boards.server.ts'
import type { Task } from '../../data/tasks.server.ts'
import type { TaskFieldError, TaskInput } from '../../domain/public/task-form.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { ChangedMeanwhile } from './changed-meanwhile.tsx'
import { VERSION_FIELD } from './public/task-form-fields.ts'
import { TaskForm, type TaskFormProps } from './public/task-form.tsx'
import { TaskFormPage } from './task-form-page.tsx'
import { closedMeanwhile, NOT_EDITED, NOT_EDITED_FORM } from './task-words.ts'
import { UnsavedTask } from './unsaved-task.tsx'

export type EditTaskPageProps = {
  /** The board; one closed since the form was opened takes no change. */
  board: Board
  /** The person's own boards, for the panel. */
  boards: readonly Board[]
  errors: readonly TaskFieldError[]
  focus: TaskFormProps['focus']
  person: SignedInPerson
  task: Task
  /** What the person wrote over an older version, which the form no longer holds (`15c`). */
  unsaved: TaskInput | null
  values: TaskInput
  /** The version of the task the form was drawn with. */
  version: number
}

/** _Upravit úkol_ (`15c`): the form of a new task, filled in and without its destination. */
export function EditTaskPage(handle: Handle<EditTaskPageProps>) {
  return () => {
    let { board, boards, errors, focus, person, task, unsaved, values, version } = handle.props
    let { closedAt, key } = board
    let address = { key, number: String(task.number) }

    return (
      <TaskFormPage
        board={board}
        boards={boards}
        parent={{ href: routes.tasks.show.href(address), name: task.title }}
        person={person}
        title="Upravit úkol"
      >
        {unsaved === null ? null : (
          <ChangedMeanwhile
            outcome={NOT_EDITED_FORM}
            task={task}
            unsaved={<UnsavedTask values={unsaved} />}
          />
        )}
        {/* The runtime updates the page in place and would leave what was typed over an older version,
            or over another task the browser's Back came from, in the fields, to be saved over this
            one. Another key is another form. */}
        <div data-rmx-key={`${task.id}-${version}`}>
          <TaskForm
            action={routes.tasks.update.href(address)}
            carried={{ name: VERSION_FIELD, value: String(version) }}
            closedNote={closedAt === null ? null : closedMeanwhile(closedAt, now(), NOT_EDITED)}
            csrfToken={getCsrfToken(getContext())}
            destination={null}
            errors={errors}
            focus={focus}
            notice={null}
            submit={{ label: 'Uložit změny', pendingLabel: 'Ukládá se…' }}
            values={values}
          />
        </div>
      </TaskFormPage>
    )
  }
}
