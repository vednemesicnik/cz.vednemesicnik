import type { css, Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import type { ButtonProps } from '@vednemesicnik/ui/public/button/component.tsx'

import type { BoardTask } from '../data/task-rows.server.ts'
import type { NextStep } from '../domain/task-moves.ts'
import { routes } from '../routes.ts'
import { MoveForm } from './tasks/move-form.tsx'

export type StepButtonProps = Pick<ButtonProps, 'variant'> & {
  boardKey: string
  /** On the button or the link, whichever the step is. */
  mix?: ReturnType<typeof css>
  /** The query that brings the person back to the list (`stepSearch()`). */
  search: string
  step: NextStep
  task: Pick<BoardTask, 'number' | 'title' | 'version'>
}

/**
 * The person's next step with a task of a list, on the board (`11b`) and in _Moje úkoly_ (`16a`).
 * The list stays where it was scrolled to, and the browser takes the focus off the button, so that
 * one press more does not start the task just taken on.
 */
export function StepButton(handle: Handle<StepButtonProps>) {
  return () => {
    let { boardKey, search, step, task, ...given } = handle.props
    let look = { ...given, size: 'sm' } as const
    let address = { key: boardKey, number: String(task.number) }
    let about = <span class="vdm-sr-only">{`: ${task.title}`}</span>
    switch (step) {
      case 'take':
        return (
          <MoveForm {...look} action={routes.tasks.take.href(address) + search} isScrollKept>
            Vezmu si to
            {about}
          </MoveForm>
        )
      case 'start':
        return (
          <MoveForm
            {...look}
            action={routes.tasks.start.href(address) + search}
            isScrollKept
            version={task.version}
          >
            Začít
            {about}
          </MoveForm>
        )
      case 'finish':
        return (
          <ButtonLink
            {...look}
            data-rmx-reset-scroll="false"
            href={routes.tasks.askFinish.href(address) + search}
          >
            Hotovo
            {about}
          </ButtonLink>
        )
    }
  }
}
