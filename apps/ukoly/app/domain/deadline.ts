import { formatDayGenitive } from '@vednemesicnik/server-kit/prague-time.ts'

import type { TaskState } from './task-state.ts'
import { longDate, shortDate } from './time.ts'

/*
 * A task's deadline, a day on the Prague calendar and the last one on time: the task is late from
 * the day after. A finished or cancelled task is never late.
 */

/** Whether an open task's deadline has passed. */
export function isLate(
  dueOn: Temporal.PlainDate | null,
  state: TaskState,
  today: Temporal.PlainDate,
): boolean {
  if (dueOn === null || state === 'done' || state === 'cancelled') return false
  return Temporal.PlainDate.compare(dueOn, today) < 0
}

/** `do 31. prosince 2026`, in a task's facts (`13a`). */
export function deadlineText(dueOn: Temporal.PlainDate): string {
  return `do ${longDate(dueOn)}`
}

/** `do čtvrtka 10. prosince`, in a list (`10d`, `16a`); a day of another year with the year. */
export function weekdayDeadlineText(dueOn: Temporal.PlainDate, today: Temporal.PlainDate): string {
  return `do ${formatDayGenitive(dueOn)}${dueOn.year === today.year ? '' : ` ${dueOn.year}`}`
}

/** `do 10. 12.`, on a card (`11b`); a day of another year with the year. */
export function cardDeadlineText(dueOn: Temporal.PlainDate, today: Temporal.PlainDate): string {
  return `do ${shortDate(dueOn, today)}`
}

/** `do čt 10. 12.`, on a phone (`13f`); a day of another year with the year. */
export function shortDeadlineText(dueOn: Temporal.PlainDate, today: Temporal.PlainDate): string {
  let weekday = dueOn.toLocaleString('cs', { weekday: 'short' })
  return `do ${weekday} ${shortDate(dueOn, today)}`
}
