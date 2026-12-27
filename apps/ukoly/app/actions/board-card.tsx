import type { Handle } from 'remix/component'
import { AvatarStack } from '@vednemesicnik/ui/public/avatar-stack/component.tsx'
import { TaskCard } from '@vednemesicnik/ui/public/task-card/component.tsx'
import { TaskCardActions } from '@vednemesicnik/ui/public/task-card-actions/component.tsx'
import { TaskCardMeta } from '@vednemesicnik/ui/public/task-card-meta/component.tsx'
import { TaskCardNumber } from '@vednemesicnik/ui/public/task-card-number/component.tsx'
import { TaskCardPeople } from '@vednemesicnik/ui/public/task-card-people/component.tsx'
import { TaskCardTitle } from '@vednemesicnik/ui/public/task-card-title/component.tsx'
import { WaitingCount } from '@vednemesicnik/ui/public/waiting-count/component.tsx'

import type { Board } from '../data/boards.server.ts'
import type { BoardTask } from '../data/task-rows.server.ts'
import { isFree } from '../domain/board-columns.ts'
import { inCardOrder, type SolverFilter } from '../domain/solver-filter.ts'
import { nextStep } from '../domain/task-moves.ts'
import { routes } from '../routes.ts'
import { solversText } from './board-page-words.ts'
import { StepButton } from './step-button.tsx'
import { TaskDay } from './task-day.tsx'

export type BoardCardProps = {
  board: Board
  /** Whose tasks the board shows; the chosen people stand first on the card. */
  filter: SolverFilter
  /** Somebody just dragged it here. */
  isChanged: boolean
  /** The person may drag it to another column or place. */
  isMovable: boolean
  /** The `id` of the person the page is for, who is _Vy_ and stands first among the solvers. */
  personId: string
  /**
   * The query of a step, which brings the person back to the board, or `null` where they can do
   * nothing: on a closed board, or outside its group.
   */
  stepSearch: string | null
  task: BoardTask
  today: Temporal.PlainDate
}

/**
 * A task on its board (`11b`): what it is, by when, who has it or that it waits for somebody, which
 * nothing on a closed board does (`11e`), and the person's next step with it.
 */
export function BoardCard(handle: Handle<BoardCardProps>) {
  return () => {
    let { board, filter, isChanged, isMovable, personId, stepSearch, task, today } = handle.props
    let step = stepSearch === null ? null : nextStep(task, personId)
    let solvers = inCardOrder(task.solvers, filter, personId)
    return (
      <TaskCard isChanged={isChanged} isMovable={isMovable}>
        <TaskCardTitle
          href={routes.tasks.show.href({ key: board.key, number: String(task.number) })}
        >
          {task.title}
        </TaskCardTitle>
        <TaskCardMeta>
          <TaskCardNumber>{`#${task.number}`}</TaskCardNumber>
          <TaskDay task={task} today={today} />
          {board.closedAt === null && isFree(task) ? <WaitingCount>Volný</WaitingCount> : null}
        </TaskCardMeta>
        {solvers.length === 0 ? null : (
          <TaskCardPeople>
            <AvatarStack names={solvers.map(({ name }) => name)} />
            <span>{solversText(task.solvers, filter, personId)}</span>
          </TaskCardPeople>
        )}
        {stepSearch === null || step === null ? null : (
          <TaskCardActions>
            <StepButton
              boardKey={board.key}
              search={stepSearch}
              step={step}
              task={task}
              variant="outline"
            />
          </TaskCardActions>
        )}
      </TaskCard>
    )
  }
}
