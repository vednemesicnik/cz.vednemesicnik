import { pragueInstant } from './time.ts'

/**
 * A meeting's states and the moves between them (`product.md` § Meeting states). The table is
 * the diagram without its self-loops, which change no state; a move the diagram lacks is added
 * to both, never as a one-off check in a controller. The store writes a move only through one
 * guarded `UPDATE` that reads this table (`move` in `data/meeting-moves.server.ts`).
 */

export type MeetingState = 'cancelled' | 'confirmed' | 'past' | 'pick' | 'voting'

/** Where a meeting in each state may move. */
export const MEETING_MOVES: Readonly<Record<MeetingState, readonly MeetingState[]>> = {
  cancelled: [],
  confirmed: ['pick', 'cancelled', 'past'],
  past: [],
  /* Back to voting is the extension (`14b`). */
  pick: ['voting', 'confirmed', 'cancelled'],
  /* `pick` follows from the deadline and is never written by this move (`stateOn`); the table
     lists it because the diagram does. */
  voting: ['pick', 'confirmed', 'cancelled'],
}

/** Every state a meeting can be in. */
export const MEETING_STATES = Object.keys(MEETING_MOVES) as MeetingState[]

/** The states the archive lists (`11d`); every other state is listed in the overview (`11a`). */
export const ARCHIVED_STATES: readonly MeetingState[] = ['past', 'cancelled']

/** Whether a meeting in `state` is listed in the archive rather than the overview. */
export function isArchived(state: MeetingState): boolean {
  return ARCHIVED_STATES.includes(state)
}

/** Whether the table lets a meeting in `from` move to `to`. */
export function canMove(from: MeetingState, to: MeetingState): boolean {
  return MEETING_MOVES[from].includes(to)
}

/** The states a meeting may move to `to` from, for the guard of the move's `UPDATE`. */
export function movesInto(to: MeetingState): MeetingState[] {
  return MEETING_STATES.filter((from) => canMove(from, to))
}

/**
 * The state a meeting is in on the Prague day `today`. A meeting stored as voting whose last day
 * of voting is before `today` is `pick` from the day after its deadline, without anything being
 * written; `isReadAs` and `effectiveState` in `data/meeting-moves.server.ts` ask the database the
 * same.
 */
export function stateOn(
  meeting: { deadline: Temporal.PlainDate; state: MeetingState },
  today: Temporal.PlainDate,
): MeetingState {
  if (meeting.state === 'voting' && Temporal.PlainDate.compare(meeting.deadline, today) < 0) {
    return 'pick'
  }
  return meeting.state
}

/**
 * Whether a date starting at `start` on the Prague wall clock can be confirmed at `at`: while
 * the meeting votes or waits for its date, before as well as after the deadline (`14a`), and only
 * before the date begins, since Google would invite to the past otherwise.
 */
export function canConfirm(
  state: MeetingState,
  start: Temporal.PlainDateTime,
  at: Temporal.Instant,
): boolean {
  if (state !== 'voting' && state !== 'pick') return false
  return Temporal.Instant.compare(pragueInstant(start), at) > 0
}

/**
 * Whether the organiser can cancel the meeting at `at` (`14q`): while it votes or waits for its
 * date, and once confirmed until its event ends. A cancellation is final, so nothing leads back.
 */
export function canCancel(
  meeting: { confirmedEvent: { endsAt: Temporal.PlainDateTime } | null; state: MeetingState },
  at: Temporal.Instant,
): boolean {
  if (meeting.state === 'voting' || meeting.state === 'pick') return true
  if (meeting.state !== 'confirmed' || meeting.confirmedEvent === null) return false
  return Temporal.Instant.compare(pragueInstant(meeting.confirmedEvent.endsAt), at) > 0
}
