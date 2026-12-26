import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { Board } from '../../data/boards.server.ts'
import type { TaskFieldError, TaskInput } from '../../domain/public/task-form.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { type Destination, FORM_KEY_FIELD } from './public/task-form-fields.ts'
import { TaskForm, type TaskFormProps } from './public/task-form.tsx'
import { TaskFormPage } from './task-form-page.tsx'
import { closedMeanwhile, NOT_ADDED, visibilityNotice } from './task-words.ts'

export type NewTaskPageProps = {
  /** The board; one closed since the form was opened takes no task (`15b`). */
  board: Board
  /** The person's own boards, for the panel. */
  boards: readonly Board[]
  destination: Destination
  errors: readonly TaskFieldError[]
  focus: TaskFormProps['focus']
  formKey: string
  person: SignedInPerson
  values: TaskInput
}

/** _Nový úkol_ (`15a`). */
export function NewTaskPage(handle: Handle<NewTaskPageProps>) {
  return () => {
    let { board, boards, destination, errors, focus, formKey, person, values } = handle.props
    let { closedAt, key, name } = board

    return (
      <TaskFormPage
        board={board}
        boards={boards}
        parent={{ href: routes.board.href({ key }), name }}
        person={person}
        title="Nový úkol"
      >
        <TaskForm
          action={routes.tasks.create.href({ key })}
          carried={{ name: FORM_KEY_FIELD, value: formKey }}
          closedNote={closedAt === null ? null : closedMeanwhile(closedAt, now(), NOT_ADDED)}
          csrfToken={getCsrfToken(getContext())}
          destination={destination}
          errors={errors}
          focus={focus}
          notice={visibilityNotice(board.groupEmail)}
          submit={{ label: 'Přidat úkol', pendingLabel: 'Přidává se…' }}
          values={values}
        />
      </TaskFormPage>
    )
  }
}
