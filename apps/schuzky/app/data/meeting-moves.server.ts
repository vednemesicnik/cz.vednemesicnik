import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { type MeetingState, movesInto } from '../domain/meeting-state.ts'
import { pragueDate } from '../domain/time.ts'

/**
 * How the stores read and change a meeting's state (`domain/meeting-state.ts`): the state it is
 * in today, read from the deadline in SQL as `stateOn` reads it in TypeScript, and the one
 * guarded `UPDATE` every move goes through.
 */

/**
 * `stateOn` in SQL: the state of the row of `meetings` on the Prague day `today`, `pick` for a
 * meeting stored as voting whose deadline is before it.
 */
export function effectiveState(today: Temporal.PlainDate): ReturnType<typeof sql> {
  return sql`(CASE WHEN meetings.state = 'voting' AND meetings.deadline < ${today.toString()}
    THEN 'pick' ELSE meetings.state END)`
}

/**
 * The state meeting `key` is in at `at`, read inside the caller's transaction, `null` for no
 * such meeting. Every write that holds only while voting runs asks this, never the stored column:
 * a vote, a join, a pending vote and its confirmation, a reminder, a removal. _Poslat odkaz znovu_
 * is guarded by the guest link's own end, and the open link's switch by its controller, where a
 * race at the end of the deadline only leaves a link that nobody can join through.
 */
export async function stateIn(
  db: Database,
  key: string,
  at: Temporal.Instant,
): Promise<MeetingState | null> {
  let found = await db.exec(
    sql`SELECT ${effectiveState(pragueDate(at))} AS state FROM meetings WHERE key = ${key}`,
  )
  let state = found.rows?.[0]?.['state']
  return typeof state === 'string' ? (state as MeetingState) : null
}

/**
 * Moves meeting `key` to `to` in one guarded `UPDATE`, only from a state the transition table
 * lets move there (`movesInto`), with `set` written beside the state (`, deadline = …`). Whether
 * a row changed: `false` means another request moved it first, or the move is not allowed, and
 * the caller answers from the state it reads then.
 */
export async function move(
  db: Database,
  key: string,
  to: MeetingState,
  at: Temporal.Instant,
  set: ReturnType<typeof sql> = sql``,
): Promise<boolean> {
  let from = movesInto(to)
  if (from.length === 0) return false
  let result = await db.exec(
    sql`UPDATE meetings SET state = ${to}${set}
      WHERE key = ${key} AND ${effectiveState(pragueDate(at))} IN ${from}`,
  )
  return (result.affectedRows ?? 0) > 0
}
