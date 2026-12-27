import type { Board } from '../data/boards.server.ts'
import type { BoardTask } from '../data/task-rows.server.ts'

/**
 * A person's task (_Moje úkoly_, `16a`): one they solve that is neither done nor cancelled, on an
 * open board whose group they are in now. The page lists these, the panel counts them, and whatever
 * else says how many tasks a person has counts them too.
 *
 * A board whose group cannot be checked has none of them, so while there is one the list may be
 * short and says so (`Membership.isUnsettled`).
 */
export type MyTask = BoardTask & {
  board: Pick<Board, 'key' | 'name'>
  /** When the person took it on. */
  takenAt: Temporal.Instant
}

/** The open ones of these boards, the only ones a person's tasks are counted on. */
export function boardsOfMyTasks(boards: readonly Board[]): Board[] {
  return boards.filter(({ closedAt }) => closedAt === null)
}

/**
 * The nearest deadline first, so one that has passed is on top. Without a deadline at the end; there,
 * and for one day, what is started goes before what is not, then what the person took on sooner.
 */
export function inMyOrder<Task extends Pick<MyTask, 'dueOn' | 'state' | 'takenAt'>>(
  tasks: readonly Task[],
): Task[] {
  return [...tasks].sort(
    (one, other) =>
      byDeadline(one.dueOn, other.dueOn) ||
      Number(other.state === 'started') - Number(one.state === 'started') ||
      Temporal.Instant.compare(one.takenAt, other.takenAt),
  )
}

function byDeadline(one: Temporal.PlainDate | null, other: Temporal.PlainDate | null): number {
  if (one === null || other === null) return Number(one === null) - Number(other === null)
  return Temporal.PlainDate.compare(one, other)
}
