import type { Meeting } from '../data/meetings.server.ts'
import type { MeetingState } from './meeting-state.ts'
import { guestLinkEnd } from './guest-link-end.ts'

/** Why the open link takes nobody in (`17g`). */
export type SharedLinkEnd =
  | { reason: 'cancelled' | 'full' | 'off' | 'replaced' }
  /** The meeting took place; `day` is the day it did. */
  | { day: Temporal.PlainDate; reason: 'past' }
  /** Voting ended on `deadline`, and the date is being picked or is confirmed. */
  | { deadline: Temporal.PlainDate; reason: 'voting-over' }

type EndingMeeting = Pick<Meeting, 'deadline' | 'durationMinutes' | 'slots'>

/**
 * Why a meeting in `state` takes no vote through the open link at `at`, or `null` while it is
 * voting. `state` is given apart, so a transaction can pass the one it read.
 */
export function votingEndOf(
  meeting: EndingMeeting,
  state: MeetingState,
  at: Temporal.Instant,
): SharedLinkEnd | null {
  switch (state) {
    case 'voting':
      return null
    case 'pick':
    case 'confirmed':
      return { deadline: meeting.deadline, reason: 'voting-over' }
    case 'past': {
      let end = guestLinkEnd({ ...meeting, state }, at)
      let day =
        end.status === 'ended' && end.ending.reason === 'past' ? end.ending.day : meeting.deadline
      return { day, reason: 'past' }
    }
    case 'cancelled':
      return { reason: 'cancelled' }
  }
}
