import type { Database, Predicate } from 'remix/data-table'
import { and, eq, gte, inList, lt, or, sql } from 'remix/data-table'

import { type MeetingState, movesInto, stateOn } from '../domain/meeting-state.ts'
import { pragueDate } from '../domain/time.ts'
import { meetings, type MeetingsRow } from './schema.generated.ts'

/**
 * How the stores read and change a meeting's state (`domain/meeting-state.ts`): the state a row
 * is in today, read as `stateOn` reads it, the same question asked of the database, and the one
 * guarded `UPDATE` every move goes through.
 */

/** The state the meeting of `row` is in on the Prague day `today`. */
export function stateOf(
  row: Pick<MeetingsRow, 'deadline' | 'state'>,
  today: Temporal.PlainDate,
): MeetingState {
  return stateOn({ deadline: Temporal.PlainDate.from(row.deadline), state: row.state }, today)
}

type StateCondition = Predicate<'meetings.deadline' | 'meetings.state'>

/** Whether `stateOf` a row of `meetings` is one of `states` on `today`, as a condition. */
export function isReadAs(
  states: readonly MeetingState[],
  today: Temporal.PlainDate,
): StateCondition {
  let isStoredVoting = eq(meetings.state, 'voting')
  let day = today.toString()
  let ways: StateCondition[] = [
    inList(
      meetings.state,
      states.filter((state) => state !== 'voting'),
    ),
  ]
  if (states.includes('voting')) ways.push(and(isStoredVoting, gte(meetings.deadline, day)))
  if (states.includes('pick')) ways.push(and(isStoredVoting, lt(meetings.deadline, day)))
  return or(...ways)
}

/**
 * `stateOf` in SQL, for a query the builder cannot write: `pick` for a meeting stored as voting
 * whose deadline is before the Prague day `today`.
 */
export function effectiveState(today: Temporal.PlainDate): ReturnType<typeof sql> {
  return sql`(CASE WHEN meetings.state = 'voting' AND meetings.deadline < ${today.toString()}
    THEN 'pick' ELSE meetings.state END)`
}

/**
 * The state meeting `key` is in at `at`, read inside the caller's transaction, `null` for no
 * such meeting. Every write that holds only while voting runs asks this, never the stored column:
 * a vote, a join, a pending vote and its confirmation, a reminder, a removal. _Poslat odkaz znovu_
 * is guarded by the guest link's own end, and the open link's switch by its actions, where a
 * race at the end of the deadline only leaves a link that nobody can join through.
 */
export async function stateIn(
  database: Database,
  key: string,
  at: Temporal.Instant,
): Promise<MeetingState | null> {
  let meeting = await database.find(meetings, { key })
  return meeting === null ? null : stateOf(meeting, pragueDate(at))
}

/**
 * Moves meeting `key` to `to` in one guarded `UPDATE`, only from a state the transition table
 * lets move there (`movesInto`), with `changes` written beside the state (a new `deadline`).
 * Whether a row changed: `false` means another request moved it first, or the move is not
 * allowed, and the caller answers from the state it reads then.
 */
export async function move(
  database: Database,
  key: string,
  to: MeetingState,
  at: Temporal.Instant,
  changes: Partial<Pick<MeetingsRow, 'cancelled_at' | 'deadline' | 'is_abandoned'>> = {},
): Promise<boolean> {
  let from = movesInto(to)
  if (from.length === 0) return false
  let result = await database.updateMany(
    meetings,
    { ...changes, state: to },
    { where: and(eq(meetings.key, key), isReadAs(from, pragueDate(at))) },
  )
  return result.affectedRows > 0
}
