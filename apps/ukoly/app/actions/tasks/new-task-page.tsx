import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { TaskFieldError, TaskInput } from '../../domain/public/task-form.ts'
import { now } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import type { Destination } from './public/task-form-fields.ts'
import { TaskForm, type TaskFormProps } from './public/task-form.tsx'
import { closedMeanwhile, visibilityNotice } from './task-words.ts'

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

/** `.ed` of `navrh.css`: the form at the design system's form measure. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/** _Nový úkol_ (`15a`): the form alone, under the way back to its board. */
export function NewTaskPage(handle: Handle<NewTaskPageProps>) {
  return () => {
    let { board, boards, destination, errors, focus, formKey, person, values } = handle.props
    let boardHref = routes.board.href({ key: board.key })

    return (
      <Document title="Nový úkol">
        <Layout activePath={boardHref} boards={boards} person={person} title={board.name}>
          <div mix={columnStyle}>
            <ParentLink href={boardHref}>{board.name}</ParentLink>
            <PageTitle>Nový úkol</PageTitle>
            <TaskForm
              action={routes.tasks.create.href({ key: board.key })}
              closedNote={board.closedAt === null ? null : closedMeanwhile(board.closedAt, now())}
              csrfToken={getCsrfToken(getContext())}
              destination={destination}
              errors={errors}
              focus={focus}
              formKey={formKey}
              notice={visibilityNotice(board.groupEmail)}
              values={values}
            />
          </div>
        </Layout>
      </Document>
    )
  }
}
