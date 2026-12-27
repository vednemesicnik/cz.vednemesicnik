import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { TaskCardActions } from '@vednemesicnik/ui/public/task-card-actions/component.tsx'

import type { BoardTask } from '../data/board-tasks.server.ts'
import type { NextStep } from '../domain/task-moves.ts'
import { routes } from '../routes.ts'
import { MoveForm } from './tasks/move-form.tsx'

export type CardStepProps = {
  boardKey: string
  /** The query that brings the person back to the board with its filter (`fromBoardSearch()`). */
  search: string
  step: NextStep
  task: Pick<BoardTask, 'number' | 'title' | 'version'>
}

const LOOK = { size: 'sm', variant: 'outline' } as const

/**
 * The one button of a card (`11b`): the person's next step with the task. The board stays where it
 * was scrolled to, and the browser takes the focus off the button, so that one press more does not
 * start the task just taken on.
 */
export function CardStep(handle: Handle<CardStepProps>) {
  return () => {
    let { boardKey, search, step, task } = handle.props
    let address = { key: boardKey, number: String(task.number) }
    let about = <span class="vdm-sr-only">{`: ${task.title}`}</span>
    return (
      <TaskCardActions>
        {step === 'take' ? (
          <MoveForm {...LOOK} action={routes.tasks.take.href(address) + search} isScrollKept>
            Vezmu si to
            {about}
          </MoveForm>
        ) : step === 'start' ? (
          <MoveForm
            {...LOOK}
            action={routes.tasks.start.href(address) + search}
            isScrollKept
            version={task.version}
          >
            Začít
            {about}
          </MoveForm>
        ) : (
          <ButtonLink
            {...LOOK}
            data-rmx-reset-scroll="false"
            href={routes.tasks.askFinish.href(address) + search}
          >
            Hotovo
            {about}
          </ButtonLink>
        )}
      </TaskCardActions>
    )
  }
}
