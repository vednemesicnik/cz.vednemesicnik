import type { Handle } from 'remix/component'
import { QueueItem } from '@vednemesicnik/ui/public/queue-item/component.tsx'
import { QueueItemActions } from '@vednemesicnik/ui/public/queue-item-actions/component.tsx'
import { QueueItemHead } from '@vednemesicnik/ui/public/queue-item-head/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { TaskCardDue } from '@vednemesicnik/ui/public/task-card-due/component.tsx'

import type { MyTask } from '../domain/my-tasks.ts'
import { stepSearch } from '../domain/step-return.ts'
import { nextStep } from '../domain/task-moves.ts'
import { STATE_NAMES } from '../domain/task-state.ts'
import { pragueDay } from '../domain/time.ts'
import { routes } from '../routes.ts'
import { deadlineFact, type Fact, othersText, takenFact } from './my-task-words.ts'
import { StepButton } from './step-button.tsx'
import { STATE_TONES } from './tasks/task-words.ts'
import { touchStyle } from './tasks/touch-style.ts'
import { narrowStyle, wideStyle } from './tasks/width-style.ts'

export type MyTaskCardProps = {
  /** The moment the page is drawn for: what is late, and what is of today. */
  at: Temporal.Instant
  /** The `id` of the person the page is for. */
  personId: string
  task: MyTask
}

function FactText(handle: Handle<{ fact: Fact }>) {
  return () => (
    <>
      <span mix={wideStyle}>{handle.props.fact.full}</span>
      <span mix={narrowStyle}>{handle.props.fact.short}</span>
    </>
  )
}

/**
 * A task of the person's own (`16a`): where it belongs, what it is, by when and with whom, its state
 * and the step that moves it on.
 */
export function MyTaskCard(handle: Handle<MyTaskCardProps>) {
  return () => {
    let { at, personId, task } = handle.props
    let { board, number, state, title } = task
    let deadline = deadlineFact(task, pragueDay(at))
    let others = othersText(task.solvers, personId)
    let taken = takenFact(task, at)
    let step = nextStep(task, personId)
    return (
      <QueueItem id={`task-${task.id}`}>
        <QueueItemHead
          kind={`${board.name} · #${number}`}
          meta={
            <>
              <TaskCardDue isLate={deadline.isLate}>
                <FactText fact={deadline} />
              </TaskCardDue>
              {others === null ? null : ` · ${others}`}
              {taken === null ? null : (
                <>
                  {' · '}
                  <FactText fact={taken} />
                </>
              )}
            </>
          }
          title={title}
          titleHref={routes.tasks.show.href({ key: board.key, number: String(number) })}
        >
          <StatusTag tone={STATE_TONES[state]}>{STATE_NAMES[state]}</StatusTag>
        </QueueItemHead>
        {step === null ? null : (
          <QueueItemActions>
            <StepButton
              boardKey={board.key}
              mix={touchStyle}
              search={stepSearch({ list: 'my' }, personId)}
              step={step}
              task={task}
            />
          </QueueItemActions>
        )}
      </QueueItem>
    )
  }
}
