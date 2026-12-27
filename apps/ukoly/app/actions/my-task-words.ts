import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MyTask } from '../domain/my-tasks.ts'
import { isLate, shortDeadlineText, weekdayDeadlineText } from '../domain/deadline.ts'
import { shortSinceText, sinceText } from '../domain/time.ts'

/* What a card of _Moje úkoly_ (`16a`, `16c`) and a row of the overview (`10d`) say of a task, as the drawings have it. */

/** A fact in full and for a phone. */
export type Fact = { full: string; short: string }

/** `do čtvrtka 10. prosince`, with a word once it has passed, or that there is none. */
export function deadlineFact(
  { dueOn, state }: Pick<MyTask, 'dueOn' | 'state'>,
  today: Temporal.PlainDate,
): Fact & { isLate: boolean } {
  if (dueOn === null) {
    let none = tied`bez termínu`
    return { full: none, isLate: false, short: none }
  }
  let isOverdue = isLate(dueOn, state, today)
  let late = isOverdue ? ' · po termínu' : ''
  return {
    full: weekdayDeadlineText(dueOn, today) + late,
    isLate: isOverdue,
    short: shortDeadlineText(dueOn, today) + late,
  }
}

/** Who else has the task, to answer whether there is somebody to agree with, or `null`. */
export function othersText(solvers: MyTask['solvers'], personId: string): string | null {
  let names = solvers.filter(({ id }) => id !== personId).map(({ name }) => name)
  if (names.length === 0) return null
  return `${names.length === 1 ? 'další řešitel' : 'další řešitelé'}: ${names.join(', ')}`
}

/** `řešíte od 27. listopadu`: how long a task not started yet has been lying, or `null`. */
export function takenFact(
  { state, takenAt }: Pick<MyTask, 'state' | 'takenAt'>,
  at: Temporal.Instant,
): Fact | null {
  if (state !== 'ready') return null
  return {
    full: `řešíte ${sinceText(takenAt, at)}`,
    short: `řešíte ${shortSinceText(takenAt, at)}`,
  }
}
