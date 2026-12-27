import type { Handle } from 'remix/component'
import { TaskCardDue } from '@vednemesicnik/ui/public/task-card-due/component.tsx'

import type { BoardTask } from '../data/task-rows.server.ts'
import { cardDeadlineText, isLate } from '../domain/deadline.ts'
import { pragueDay, shortDate } from '../domain/time.ts'

/** A task's deadline, or for a finished one, which is never late, the day it was finished. */
export function TaskDay(handle: Handle<{ task: BoardTask; today: Temporal.PlainDate }>) {
  return () => {
    let { task, today } = handle.props
    if (task.doneAt !== null) {
      return <TaskCardDue>{`hotovo ${shortDate(pragueDay(task.doneAt), today)}`}</TaskCardDue>
    }
    if (task.dueOn === null) return null
    let isOverdue = isLate(task.dueOn, task.state, today)
    return (
      <TaskCardDue isLate={isOverdue}>
        {cardDeadlineText(task.dueOn, today) + (isOverdue ? ' · po termínu' : '')}
      </TaskCardDue>
    )
  }
}
